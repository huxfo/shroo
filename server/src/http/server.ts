import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

import type { CatalogRepository } from '../catalog/repository.ts';
import { createLiveChecker } from './live.ts';
import type { CatalogProduct } from '../catalog/types.ts';

export type ApiOptions = {
  repo: CatalogRepository;
  corsOrigins: string[];
  trustProxy?: boolean;
  /** Requests per IP per minute. */
  rateLimit?: number;
  /** Newest products per shop in `/catalog/capture` (the website's start-up list). */
  capturePerShop?: number;
  /** Ids always in `/catalog/capture`, whatever the per-shop limit — the home page's hand-picked pieces. */
  alwaysInclude?: string[];
  log?: (line: string) => void;
  /** For tests: what the live check uses to reach shops. */
  fetchImpl?: typeof fetch;
};

const CATEGORIES = new Set(['jacket', 'jeans', 'top', 'skirt', 'knit', 'shoes', 'bag', 'piece']);
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 48;

/** A product in the shape the app's bundled capture uses (`public/curated-products.json`), so the app can swap one for the other. */
export function toCapture(p: CatalogProduct) {
  return {
    id: p.id,
    brand: p.brand,
    name: p.title,
    url: p.url,
    image: p.image,
    images: p.images,
    type: p.productType,
    createdAt: p.shopCreatedAt,
    ...(p.gender ? { gender: p.gender } : {}),
    ...(p.priceMinor !== null
      ? {
          price: p.priceMinor / 100,
          wasPrice: p.wasPriceMinor !== null ? p.wasPriceMinor / 100 : null,
          onSale: p.wasPriceMinor !== null,
          currency: p.currency,
          color: p.color,
          sizes: p.sizes,
          sizesInStock: p.sizesInStock,
        }
      : {}),
    checkedAt: p.lastCheckedAt,
  };
}

/** What the API shows of a product — everything except internal bookkeeping. */
function publicProduct(p: CatalogProduct) {
  const { wearable: _w, source: _s, ...rest } = p;
  return rest;
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function createApi(options: ApiOptions): Server {
  const { repo, corsOrigins } = options;
  const log = options.log ?? (() => {});
  // A product page checks a screenful of items live (via /live), so allow a busy visitor a few pages a minute.
  const perMinute = options.rateLimit ?? 600;
  const hits = new Map<string, { count: number; resetAt: number }>();
  const live = createLiveChecker(options.fetchImpl);
  let capture: { version: string; etag: string; json: Buffer; gzip: Buffer } | null = null;

  function clientIp(req: IncomingMessage): string {
    const fwd = req.headers['x-forwarded-for'];
    if (options.trustProxy && typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
    return req.socket.remoteAddress ?? 'unknown';
  }

  function rateLimited(ip: string): boolean {
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || h.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + 60_000 });
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return false;
    }
    h.count++;
    return h.count > perMinute;
  }

  function send(req: IncomingMessage, res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    const type = typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8';
    const raw = Buffer.from(text);
    const gzip = raw.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    res.writeHead(status, { 'content-type': type, ...(gzip ? { 'content-encoding': 'gzip' } : {}), vary: 'Origin, Accept-Encoding', ...extra });
    res.end(gzip ? gzipSync(raw) : raw);
  }

  async function sendCapture(req: IncomingMessage, res: ServerResponse) {
    const version = await repo.version();
    if (!capture || capture.version !== version) {
      const json = Buffer.from(JSON.stringify((await repo.listAll(options.capturePerShop ?? 700, options.alwaysInclude ?? [])).map(toCapture)));
      capture = { version, etag: `"${createHash('sha1').update(json).digest('hex').slice(0, 20)}"`, json, gzip: gzipSync(json) };
    }
    const headers: Record<string, string> = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
      etag: capture.etag,
      vary: 'Origin, Accept-Encoding',
    };
    if (req.headers['if-none-match'] === capture.etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    res.writeHead(200, { ...headers, ...(gzip ? { 'content-encoding': 'gzip' } : {}) });
    res.end(gzip ? capture.gzip : capture.json);
  }

  function intParam(v: string | null, fallback: number, min: number, max: number, name: string): number {
    if (v === null || v === '') return fallback;
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${name} must be a whole number from ${min} to ${max}`);
    return n;
  }

  async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (path === '/health') return send(req, res, 200, 'ok', { 'cache-control': 'no-store' });
    if (path === '/catalog/capture') return sendCapture(req, res);
    if (path === '/catalog/products') {
      const q = url.searchParams;
      const category = q.get('category') || undefined;
      if (category && !CATEGORIES.has(category)) throw new HttpError(400, `category must be one of ${[...CATEGORIES].join(', ')}`);
      const rawGender = q.get('gender') || undefined;
      if (rawGender && rawGender !== 'women' && rawGender !== 'men') throw new HttpError(400, 'gender must be women or men');
      const gender = rawGender as 'women' | 'men' | undefined;
      const query = (q.get('query') ?? '').trim().slice(0, 200) || undefined;
      const page = intParam(q.get('page'), 1, 1, 10_000, 'page');
      const limit = intParam(q.get('limit'), DEFAULT_LIMIT, 1, MAX_LIMIT, 'limit');
      const { products, total } = await repo.search({ query, category, retailer: q.get('retailer') || undefined, gender, page, limit });
      return send(req, res, 200, { products: products.map(publicProduct), page, limit, total }, { 'cache-control': 'public, max-age=60' });
    }
    const liveMatch = /^\/live\/([^/]+)\/([^/]+)$/.exec(path);
    if (liveMatch) {
      const r = await live.read(liveMatch[1].toLowerCase(), liveMatch[2], url.searchParams.has('fresh'));
      const raw = Buffer.from(r.body);
      const gzip = raw.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
      res.writeHead(r.status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': r.status === 200 ? 'public, max-age=120' : 'no-store',
        vary: 'Origin, Accept-Encoding',
        ...(gzip ? { 'content-encoding': 'gzip' } : {}),
      });
      res.end(gzip ? gzipSync(raw) : raw);
      return;
    }
    const one = /^\/catalog\/products\/([^/]+)$/.exec(path);
    if (one) {
      const product = await repo.get(decodeURIComponent(one[1]));
      if (!product) throw new HttpError(404, 'no such product');
      return send(req, res, 200, publicProduct(product), { 'cache-control': 'public, max-age=60' });
    }
    throw new HttpError(404, 'not found');
  }

  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && corsOrigins.includes(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('access-control-allow-methods', 'GET, OPTIONS');
      res.setHeader('access-control-allow-headers', 'content-type, if-none-match');
      res.setHeader('access-control-max-age', '86400');
    }
    res.setHeader('x-content-type-options', 'nosniff');
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method not allowed');
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname !== '/health' && rateLimited(clientIp(req))) {
        throw new HttpError(429, 'too many requests — slow down');
      }
      await route(req, res, url);
    } catch (e) {
      if (e instanceof HttpError) return send(req, res, e.status, { error: e.message });
      log(`500 ${req.method} ${req.url}: ${e instanceof Error ? e.message : String(e)}`);
      send(req, res, 500, { error: 'something went wrong' });
    }
  });
}
