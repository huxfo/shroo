/**
 * Live price and stock, read from the shop at the moment a shopper asks.
 *
 * Runs as a Cloudflare Pages Function on Shroo's own domain, so it ships with
 * the site (no separate server or account). The browser asks Shroo, Shroo asks
 * the shop's public `products/<handle>.js`, and the answer is cached at the
 * edge for a couple of minutes so a busy page doesn't hammer a small shop.
 *
 *   GET /api/live/<domain>/<handle>   →  the shop's own product JSON, unchanged
 *                                        404 if the shop says it's gone
 *                                        400 if <domain> isn't a shop Shroo shows
 *
 * Same contract as the Node server's `/live` route (`server/src/http/live.ts`),
 * so the app treats either one the same way.
 */
import { SHOPIFY_STORES, storeBase } from '../../constants/catalog/live/stores';

/** Seconds a good reading is reused. Short, because the point is a live price. */
export const FRESH_SECONDS = 120;
/** A "no longer listed" answer changes rarely. */
export const GONE_SECONDS = 1800;
const TIMEOUT_MS = 8_000;

export type LiveAnswer = { status: number; body: string; maxAge: number };

const json = (status: number, error: string): LiveAnswer => ({ status, body: JSON.stringify({ error }), maxAge: 0 });

export function shopUrlFor(domain: string, handle: string, fresh: boolean): string | LiveAnswer {
  const store = SHOPIFY_STORES.find((s) => s.domain === domain.toLowerCase());
  if (!store) return json(400, 'not a shop Shroo shows');
  let decoded: string;
  try {
    decoded = decodeURIComponent(handle);
  } catch {
    return json(400, 'bad product handle');
  }
  if (!/^[a-z0-9][a-z0-9\-_.]*$/i.test(decoded) || decoded.length > 255) return json(400, 'bad product handle');
  return `${storeBase(store)}/products/${encodeURIComponent(decoded)}.js${fresh ? `?shroo=${Date.now()}` : ''}`;
}

export async function readLive(
  domain: string,
  handle: string,
  fresh: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<LiveAnswer> {
  const url = shopUrlFor(domain, handle, fresh);
  if (typeof url !== 'string') return url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': 'Shroo price check (+https://shroo.uk/how-it-works)' },
    });
    if (res.status === 404) return { status: 404, body: JSON.stringify({ error: 'no longer listed' }), maxAge: GONE_SECONDS };
    if (!res.ok) return json(res.status === 429 ? 429 : 502, `shop answered ${res.status}`);
    const body = await res.text();
    // A shop behind a bot wall can answer 200 with an HTML page; that isn't a price.
    if (!body.trimStart().startsWith('{')) return json(502, 'shop sent something other than product data');
    return { status: 200, body, maxAge: FRESH_SECONDS };
  } catch {
    return json(502, 'shop unreachable');
  } finally {
    clearTimeout(timer);
  }
}
