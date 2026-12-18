/**
 * The raw discovery capture, native build.
 *
 * Native bundles this straight into the app (Metro inlines a `require`d JSON
 * file as JS source, same as any other module) — there's no "download it
 * over the network on every visit" problem for a native binary the way there
 * is for the web export, so it stays a plain synchronous import here. The
 * web build (`catalogData.web.ts`, picked automatically by Metro's platform
 * extension resolution) fetches the same underlying file instead; see that
 * file and `constants/catalog/README.md` for why.
 *
 * The app on a phone keeps the bundled list even when a catalogue server is
 * configured (`./catalogApi.ts`) — the website reads the server. Swapping the
 * list in after start-up on native needs the index rebuilt in place; that's
 * a follow-up, see `server/README.md`.
 */
import RAW from '@/public/curated-products.json';

export function getRawCaptureSync(): unknown[] | undefined {
  return RAW as unknown[];
}

export function isRawCaptureLoaded(): boolean {
  return true;
}

export function loadRawCapture(_opts: { background?: boolean } = {}): Promise<unknown[]> {
  return Promise.resolve(RAW as unknown[]);
}

/** Native has the whole list from the start; there's no starter step. */
export function loadStarterCapture(): Promise<boolean> {
  return Promise.resolve(false);
}

/** Native has the whole list from the start, so there's never a partial one. */
export function onPartialCapture(_listener: () => void): () => void {
  return () => {};
}

export function rawCaptureVersion(): number {
  return -1;
}

export function loadShopCapture(_retailerId: string): Promise<void> {
  return Promise.resolve();
}
