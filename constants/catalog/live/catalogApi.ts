/**
 * The catalogue server (`server/`, see `server/README.md`), when one is
 * configured. It serves the same product list the app otherwise bundles
 * (`public/curated-products.json`), but refreshed from every shop every few
 * hours instead of frozen at a one-off capture.
 *
 * `EXPO_PUBLIC_API_URL` is just the server's address — not a secret (anything
 * EXPO_PUBLIC_ ships inside the app). Unset, or the server unreachable, and
 * the app carries on exactly as before with the bundled list: the server is
 * an upgrade, never a dependency.
 */
import { reportError } from '@/constants/errorReporting';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || undefined;

const TIMEOUT_MS = 10_000;

export function catalogApiUrl(): string | undefined {
  return API_URL;
}

/**
 * The server's current product list, or `undefined` if there's no server
 * configured or it didn't answer properly in time — the caller then falls
 * back to the bundled list. Never throws.
 */
export async function fetchServerCapture(): Promise<unknown[] | undefined> {
  if (!API_URL) return undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/catalog/capture`, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`catalogue server answered ${res.status}`);
    const data: unknown = await res.json();
    // An empty list means the server hasn't been filled yet — the bundled list is better than nothing.
    if (!Array.isArray(data) || data.length === 0) throw new Error('catalogue server returned no products');
    return data;
  } catch (e) {
    reportError(e, { scope: 'catalog', severity: 'warning', detail: { op: 'server-capture' } });
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
