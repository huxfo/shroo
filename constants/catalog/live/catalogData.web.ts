/**
 * The raw discovery capture, web build.
 *
 * Importing the ~17MB catalogue JSON the way native does would inline the
 * whole thing into the one JS bundle the web export ships — measured at
 * 18.7MB raw / ~2.1MB brotli, on top of whatever the app's actual code
 * weighs, and all of it blocking first paint on a client that has to
 * download and parse it before a single screen can render. See
 * `constants/catalog/README.md` for the measurements.
 *
 * Instead `public/curated-products.json` (same file, served as a plain
 * static asset — the same mechanism as `public/favicon.png`) is fetched once,
 * lazily, the first time anything actually asks for it, parsed by the
 * browser's own `JSON.parse` rather than evaluated as JS source. Until that
 * resolves, `getRawCaptureSync` returns `undefined` — never a guess, never a
 * stale default — and `constants/catalog/live/index.ts` treats that exactly
 * like "not loaded yet", the same way everything else in this catalogue
 * treats "not confirmed yet".
 *
 * With a catalogue server configured (`EXPO_PUBLIC_API_URL`, see
 * `./catalogApi.ts`) the list comes from the server instead — the same shape,
 * kept fresh — and this file falls back to the bundled one if it can't.
 */

import { fetchServerCapture } from './catalogApi';

let cached: unknown[] | undefined;
let inFlight: Promise<unknown[]> | null = null;

export function getRawCaptureSync(): unknown[] | undefined {
  return cached;
}

export function isRawCaptureLoaded(): boolean {
  return cached !== undefined;
}

export function loadRawCapture(): Promise<unknown[]> {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    // The catalogue server's fresh list when one is configured
    // (`./catalogApi.ts`), else — or if it's down — the bundled snapshot.
    inFlight = fetchServerCapture()
      .then(
        (fresh) =>
          fresh ??
          fetch('/curated-products.json').then((res) => {
            if (!res.ok) throw new Error(`catalogue fetch failed: ${res.status}`);
            return res.json() as Promise<unknown[]>;
          }),
      )
      .then((data: unknown[]) => {
        cached = data;
        return data;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Test-only: forget the cached/in-flight fetch so a test can re-drive loading. */
export function resetRawCapture(): void {
  cached = undefined;
  inFlight = null;
}
