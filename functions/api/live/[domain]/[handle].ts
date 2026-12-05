/**
 * Cloudflare Pages Function: `/api/live/<domain>/<handle>`. See `functions/_lib/live.ts`.
 * Cloudflare's own types aren't installed in this project, so the few it uses are spelled out here.
 */
import { readLive } from '../../../_lib/live';

type Ctx = {
  request: Request;
  params: { domain: string; handle: string };
  waitUntil: (p: Promise<unknown>) => void;
};

declare const caches: { default: { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> } };

export async function onRequestGet(ctx: Ctx): Promise<Response> {
  const url = new URL(ctx.request.url);
  const fresh = url.searchParams.has('fresh');
  // One cache entry per product, whatever query string the caller added.
  const cacheKey = new Request(`${url.origin}/api/live/${ctx.params.domain.toLowerCase()}/${ctx.params.handle}`);
  const cache = caches.default;
  if (!fresh) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  const r = await readLive(ctx.params.domain, ctx.params.handle, fresh);
  const res = new Response(r.body, {
    status: r.status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': r.maxAge ? `public, max-age=${r.maxAge}` : 'no-store',
      'x-shroo-checked-at': new Date().toISOString(),
    },
  });
  if (r.maxAge) ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
