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
 * Instead the same list, split into one file per shop under `public/catalog/`
 * and served as plain static assets (the same mechanism as `public/favicon.png`), is fetched once,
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

/**
 * What has arrived so far while the full list is still downloading: the small
 * starter file (`public/catalog/starter.json`, a few newest pieces per shop)
 * and any single shop file asked for early by a product link. Enough for the
 * home feed and for one product page to show at once; search, shop pages and
 * "not found" still wait for the full list (`isRawCaptureLoaded`).
 */
let partial: unknown[] = [];
let partialVersion = 0;
/** Where each piece sits in `partial`, so a shop's full file can replace its starter copy (which has one photo). */
const seenPartialIds = new Map<string, number>();
const partialListeners = new Set<() => void>();

function addPartial(rows: unknown[]): void {
  let added = 0;
  for (const r of rows) {
    const id = (r as { id?: unknown })?.id;
    if (typeof id !== 'string') continue;
    const at = seenPartialIds.get(id);
    if (at === undefined) {
      seenPartialIds.set(id, partial.length);
      partial.push(r);
    } else {
      partial[at] = r;
    }
    added++;
  }
  if (!added || cached) return;
  partialVersion++;
  for (const l of partialListeners) l();
}

/** Called when early pieces arrive before the full list (see `partial`). */
export function onPartialCapture(listener: () => void): () => void {
  partialListeners.add(listener);
  return () => partialListeners.delete(listener);
}

/** Bumps each time more of the list is in hand; for callers that cache what they build from it. */
export function rawCaptureVersion(): number {
  return cached ? -1 : partialVersion;
}

export function getRawCaptureSync(): unknown[] | undefined {
  return cached ?? (partial.length ? partial : undefined);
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
      .then((fresh) => fresh ?? fetchShopFiles())
      .then((data: unknown[]) => {
        cached = data;
        partial = [];
        seenPartialIds.clear();
        return data;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

type CatalogIndex = { shops?: { id?: unknown; file?: unknown }[] };
let indexFetch: Promise<CatalogIndex> | null = null;
const fileFetches = new Map<string, Promise<unknown[]>>();

function catalogIndex(): Promise<CatalogIndex> {
  if (!indexFetch) {
    indexFetch = fetch('/catalog/index.json').then((res) => {
      if (!res.ok) throw new Error(`catalogue index failed: ${res.status}`);
      return res.json() as Promise<CatalogIndex>;
    });
    indexFetch.catch(() => {
      indexFetch = null;
    });
  }
  return indexFetch;
}

/** One catalogue file, fetched at most once however many callers want it. */
function catalogFile(file: string): Promise<unknown[]> {
  let run = fileFetches.get(file);
  if (!run) {
    run = fetch(`/catalog/${file}`).then((r) => {
      if (!r.ok) throw new Error(`catalogue file ${file} failed: ${r.status}`);
      return r.json().then((v) => (Array.isArray(v) ? v : []));
    });
    run.catch(() => fileFetches.delete(file));
    fileFetches.set(file, run);
  }
  return run;
}

const SAFE_FILE = /^[a-z0-9-]+\.json$/;

/** Head-start fetches (starter, a linked piece's shop) that the rest of the list lets finish first. */
const headStarts: Promise<unknown>[] = [];
/** How long the rest of the list holds back for them at most, so a slow one never stalls it. */
const HEAD_START_MS = 2500;

/**
 * Fetch one shop's file ahead of the rest, so a product link opened cold shows
 * its piece as soon as that one file lands instead of after all of them.
 */
export function loadShopCapture(retailerId: string): Promise<void> {
  if (cached) return Promise.resolve();
  const run = loadShopFile(retailerId);
  headStarts.push(run);
  return run;
}

async function loadShopFile(retailerId: string): Promise<void> {
  try {
    const index = await catalogIndex();
    const file = (index.shops ?? []).find((s) => s.id === retailerId)?.file;
    if (typeof file !== 'string' || !SAFE_FILE.test(file)) return;
    addPartial(await catalogFile(file));
  } catch {
    // The full load reports its own failure; this was only a head start.
  }
}

/** The small starter file — shown first so the home feed isn't waiting on every shop. */
async function loadStarter(): Promise<void> {
  try {
    addPartial(await catalogFile('starter.json'));
  } catch {
    // No starter (an older build): the full list still arrives as before.
  }
}

/**
 * The catalogue as one small file per shop (`public/catalog/`, rebuilt every
 * night by `scripts/refreshCatalog.mjs`), fetched in parallel so a phone never
 * downloads the whole list as one blocking file. The starter file goes first
 * so the home page has something to show straight away. A shop whose file
 * fails is left out rather than failing the page; only if every one fails
 * does the old single-file list get a try.
 */
async function fetchShopFiles(): Promise<unknown[]> {
  headStarts.push(loadStarter());
  try {
    const index = await catalogIndex();
    // Let the small head-start files arrive before 58 others compete with them.
    await Promise.race([Promise.allSettled(headStarts), new Promise((r) => setTimeout(r, HEAD_START_MS))]);
    const files = (index.shops ?? []).map((s) => s.file).filter((f): f is string => typeof f === 'string' && SAFE_FILE.test(f));
    const parts = await Promise.allSettled(files.map(catalogFile));
    const all = parts.flatMap((p) => (p.status === 'fulfilled' && Array.isArray(p.value) ? p.value : []));
    if (all.length) return all;
    throw new Error('no catalogue files loaded');
  } catch (e) {
    const res = await fetch('/curated-products.json');
    if (!res.ok) throw e;
    return (await res.json()) as unknown[];
  }
}

/** Test-only: forget the cached/in-flight fetch so a test can re-drive loading. */
export function resetRawCapture(): void {
  cached = undefined;
  inFlight = null;
  partial = [];
  partialVersion = 0;
  seenPartialIds.clear();
  indexFetch = null;
  fileFetches.clear();
  headStarts.length = 0;
}
