/**
 * Live product checks, done by the server instead of by each visitor's browser.
 *
 * The website used to ask every shop directly (`products/<handle>.js`) from the
 * visitor's own browser: ~100 requests a page to 30 different companies, each
 * seeing the visitor's IP address. Now the browser asks Shroo, and Shroo asks
 * the shop — once, then answers everyone else from a short cache.
 *
 *   GET /live/<domain>/<handle>   →  the shop's own product JSON, unchanged
 *                                    404 if the shop says it's gone
 *                                    400 if <domain> isn't a shop Shroo shows
 */
import { SHOPIFY_STORES, storeBase } from '../../../constants/catalog/live/stores.ts';

const TTL_MS = 5 * 60_000;
const NOT_FOUND_TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 5_000;
const TIMEOUT_MS = 10_000;

type Cached = { at: number; status: number; body: string };

export type LiveResult = { status: number; body: string };

export function createLiveChecker(fetchImpl: typeof fetch = fetch) {
  const cache = new Map<string, Cached>();
  const inFlight = new Map<string, Promise<LiveResult>>();

  async function read(domain: string, handle: string, fresh: boolean): Promise<LiveResult> {
    const store = SHOPIFY_STORES.find((s) => s.domain === domain);
    if (!store) return { status: 400, body: JSON.stringify({ error: 'not a shop Shroo shows' }) };
    if (!/^[a-z0-9][a-z0-9-_.%]*$/i.test(handle) || handle.length > 255) {
      return { status: 400, body: JSON.stringify({ error: 'bad product handle' }) };
    }
    const key = `${domain}/${handle}`;
    const hit = cache.get(key);
    const ttl = hit?.status === 404 ? NOT_FOUND_TTL_MS : TTL_MS;
    // `fresh` (double-checking a "sold out" reading) still reuses a reading under 30s old, so it can't be used to hammer a shop.
    if (hit && Date.now() - hit.at < (fresh ? 30_000 : ttl)) return hit;
    const pending = inFlight.get(key);
    if (pending) return pending;

    const p = (async (): Promise<LiveResult> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const url = `${storeBase(store)}/products/${encodeURIComponent(decodeURIComponent(handle))}.js${fresh ? `?shroo=${Date.now()}` : ''}`;
        const res = await fetchImpl(url, { signal: controller.signal, headers: { accept: 'application/json' } });
        if (res.status === 404) {
          const r = { at: Date.now(), status: 404, body: JSON.stringify({ error: 'no longer listed' }) };
          remember(key, r);
          return r;
        }
        if (!res.ok) return { status: res.status === 429 ? 429 : 502, body: JSON.stringify({ error: `shop answered ${res.status}` }) };
        const body = await res.text();
        const r = { at: Date.now(), status: 200, body };
        remember(key, r);
        return r;
      } catch {
        return { status: 502, body: JSON.stringify({ error: 'shop unreachable' }) };
      } finally {
        clearTimeout(timer);
        inFlight.delete(key);
      }
    })();
    inFlight.set(key, p);
    return p;
  }

  function remember(key: string, value: Cached) {
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, value);
  }

  return { read };
}
