/**
 * The discovery index — what the live provider knows *exists*, before it knows
 * anything about price or stock.
 *
 * Finding products and confirming them are two different jobs with very
 * different costs. Confirming is cheap and safe: `products/<handle>.js` is
 * uncached-but-unthrottled and answers in ~230ms, so anything a user actually
 * looks at gets re-read from the retailer. Discovery is the expensive half —
 * `products.json` paging earns a `429` with `retry-after: 60` almost
 * immediately, so it can't be the thing a feed waits on.
 *
 * The bundled capture is reused for discovery only: titles, images, handles and
 * categories, which don't go stale in a way that misleads a shopper. Every
 * trust-sensitive value it also happens to contain — price, sizes, stock — is
 * dropped on the floor here rather than carried forward, because the whole
 * problem being fixed was a snapshot's stale numbers reading as live fact.
 *
 * An index entry therefore starts life with `not-checked` availability and no
 * confirmed price, and only gains them by being verified.
 *
 * It's also where non-clothing stock gets filtered out entirely — bags,
 * jewellery, beauty, home goods and the like never become an entry at all
 * (see `isClothingOrShoes` in `../categories`), so nothing downstream has to
 * re-check that a feed item is actually a garment or a shoe.
 *
 * The raw capture itself comes from `./catalogData` (native: bundled and
 * synchronous; web: fetched lazily — see that file). `indexEntries()` stays
 * synchronous on every platform regardless: it returns `[]` until the raw
 * data is actually in hand, same shape as a product with no confirmed price
 * yet, rather than forcing every caller to become async. `ensureIndexLoaded`
 * is what actually waits for it — wired into `liveCatalog.hydrate()`.
 */

import { isClothingOrShoes } from '@/constants/catalog/categories';

import { getRawCaptureSync, isRawCaptureLoaded, loadRawCapture, loadShopCapture, loadStarterCapture, onPartialCapture, rawCaptureVersion } from './catalogData';
import { SHOPIFY_STORES, handleFromUrl, storeBase, type ShopifyStore } from './shopify';

export type IndexEntry = {
  /** `cur:<domain>:<shopifyId>` — stable across captures and live reads. */
  id: string;
  store: ShopifyStore;
  handle: string;
  title: string;
  /** Retailer category, used for the icon and for search. Cosmetic, not a claim. */
  productType?: string;
  /**
   * The retailer's own department tag, where one was captured — never
   * inferred from the brand or the title. Most entries have no value here:
   * only a handful of the capture's own retailers tag this per-product at
   * all (see `constants/catalog/README.md`), so absence means "the shop
   * didn't say", not "unisex" or "men's".
   */
  gender?: 'women' | 'men' | 'unisex';
  image: string;
  images?: string[];
  productUrl: string;
  /** ms epoch the shop's own `created_at` reports this product was added. Absent if the capture didn't carry one. */
  createdAt?: number;
  /** Price at capture time, shop currency — for ordering search results only (see `Product.capturedPrice`). */
  capturedPrice?: { minor: number; currency: string };
};

/** Brands in the capture that have no readable live source — see README. */
export const UNVERIFIABLE_BRANDS = ['H&M'] as const;

type RawCapture = {
  id?: string;
  brand?: string;
  name?: string;
  url?: string;
  image?: string;
  images?: string[];
  type?: string | null;
  gender?: 'women' | 'men' | 'unisex';
  createdAt?: string;
  price?: number;
  currency?: string;
};

/**
 * A shop's internal sample or test listing rather than something a customer
 * can buy — e.g. "SAMPLE-Blanca Dress". Real names that merely contain the word
 * ("Test Drive Hoodie", "Sample Sale Top") are left alone.
 */
export function isPlaceholderListing(title: string): boolean {
  return /^\s*(sample\s*[-–:]|sample\s*$|test\s+product\b|do\s+not\s+(buy|use|purchase)\b)/i.test(title);
}

const byBrand = new Map(SHOPIFY_STORES.map((s) => [s.brand, s]));

/** Exported for tests only. */
export function toEntry(r: RawCapture): IndexEntry | undefined {
  const store = r.brand ? byBrand.get(r.brand) : undefined;
  if (!store) return undefined;

  const handle = handleFromUrl(r.url);
  // Some shops put markup in their titles ("<b>DREAM</b> Iris Top"): show the words only.
  const title = r.name?.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  // The nightly files leave out `image` when it's just the first of `images`.
  const cover = typeof r.image === 'string' ? r.image : r.images?.[0];
  if (!handle || !title || typeof cover !== 'string' || !cover.startsWith('http')) return undefined;

  // Discover only garments and shoes — no bags, jewellery, beauty, home, etc.
  if (!isClothingOrShoes(r.type ?? undefined, title)) return undefined;

  // Shops' own placeholder/test listings ("SAMPLE-Blanca Dress") aren't for sale.
  if (isPlaceholderListing(title)) return undefined;

  // The capture ids these as `<domain>:<shopifyId>`; keep the numeric tail.
  const shopifyId = (r.id ?? '').split(':').pop();
  if (!shopifyId) return undefined;

  const gallery = [cover, ...(r.images ?? [])]
    .filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
    .filter((u, i, all) => all.indexOf(u) === i)
    .slice(0, 6);

  const createdAtMs = r.createdAt ? Date.parse(r.createdAt) : NaN;

  return {
    id: `cur:${store.domain}:${shopifyId}`,
    store,
    handle,
    title,
    productType: r.type?.trim() || undefined,
    // The product's own tag, else the shop's single department (`ShopifyStore.department`).
    gender: r.gender === 'women' || r.gender === 'men' || r.gender === 'unisex' ? r.gender : store.department,
    image: gallery[0],
    images: gallery.length > 1 ? gallery : undefined,
    productUrl: `${storeBase(store)}/products/${handle}`,
    createdAt: Number.isFinite(createdAtMs) ? createdAtMs : undefined,
    capturedPrice:
      typeof r.price === 'number' && r.price > 0 && typeof r.currency === 'string'
        ? { minor: Math.round(r.price * 100), currency: r.currency }
        : undefined,
  };
}

let cache: IndexEntry[] | null = null;
/** Whether `cache` was built from the real capture rather than "not loaded yet". */
let cacheIsReal = false;
let byId: Map<string, IndexEntry> | null = null;
/** Which partial list `cache` was built from, while the full one is still on its way. */
let builtFromVersion = -2;

function buildEntries(raw: unknown[]): IndexEntry[] {
  const seen = new Set<string>();
  return (raw as RawCapture[]).map(toEntry).filter((e): e is IndexEntry => {
    if (!e || seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

/**
 * Every indexed product that has a live source behind it. `[]` until the raw
 * capture is loaded (always true on native; briefly true on web, before its
 * first fetch resolves — see `ensureIndexLoaded`), never a partial or stale
 * guess in between.
 */
export function indexEntries(): IndexEntry[] {
  if (cache && cacheIsReal) return cache;
  const version = rawCaptureVersion();
  if (cache && version === builtFromVersion && !isRawCaptureLoaded()) return cache;
  const raw = getRawCaptureSync();
  cache = raw ? buildEntries(raw) : [];
  cacheIsReal = isRawCaptureLoaded();
  builtFromVersion = version;
  byId = null;
  return cache;
}

/**
 * Whether some pieces are in hand before the full list (web only): the starter
 * file, or the one shop a product link asked for. Enough to show the home feed
 * or that one product; not enough to say a search found nothing or a piece is
 * gone — those still wait for `isIndexReady()`.
 */
export function hasIndexPreview(): boolean {
  return isRawCaptureLoaded() || (getRawCaptureSync()?.length ?? 0) > 0;
}

/** Changes whenever more early pieces arrive; `-1` once the full list is in. For `useSyncExternalStore`. */
export function indexPreviewVersion(): number {
  return isRawCaptureLoaded() ? -1 : rawCaptureVersion();
}

/**
 * Fetch the shop behind a product id (`cur:<domain>:<n>`, wrapped or not)
 * ahead of the rest of the list, so a product link opens as soon as that one
 * shop's file lands. A no-op once everything is loaded.
 */
export function preloadEntryShop(id: string | undefined): Promise<void> {
  if (!id || isRawCaptureLoaded()) return Promise.resolve();
  const m = /cur:([^:]+):\d+/.exec(id);
  const store = m ? SHOPIFY_STORES.find((st) => st.domain === m[1]) : undefined;
  return store ? loadShopCapture(store.retailerId) : Promise.resolve();
}

export function indexEntry(id: string): IndexEntry | undefined {
  if (!byId) byId = new Map(indexEntries().map((e) => [e.id, e]));
  return byId.get(id);
}

/** Whether the raw capture has actually loaded — see `./catalogData`. */
export function isIndexReady(): boolean {
  return isRawCaptureLoaded();
}

/**
 * Where loading the product list stands. Kept apart from "ready" so a failed
 * download is a state of its own — a screen can say so and offer a retry —
 * rather than looking exactly like one that's still in progress.
 */
export type IndexLoadStatus = 'loading' | 'ready' | 'failed';

let lastAttemptFailed = false;

export function indexLoadStatus(): IndexLoadStatus {
  if (isRawCaptureLoaded()) return 'ready';
  return lastAttemptFailed ? 'failed' : 'loading';
}

const statusListeners = new Set<() => void>();

/** Notified whenever `indexLoadStatus()` (and so `isIndexReady()`) may have changed. */
export function subscribeIndexStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/** @deprecated name kept for existing callers — same as `subscribeIndexStatus`. */
export const subscribeIndexReady = subscribeIndexStatus;

function notifyStatus(): void {
  for (const listener of statusListeners) listener();
}

// Early pieces arriving count as a change too, so screens that show a preview re-render.
onPartialCapture(notifyStatus);

/**
 * Waits for the raw capture (a no-op on native, where it's already there).
 * Called from `liveCatalog.hydrate()` at app startup, and again by a retry
 * after a failure — never required before `indexEntries()` can be called,
 * only before it can return anything. Rejects if the list couldn't be
 * loaded, after recording the failure so screens can show it.
 */
export async function ensureIndexLoaded(opts: { background?: boolean } = {}): Promise<void> {
  if (lastAttemptFailed) {
    // A retry: back to "loading" while we try again.
    lastAttemptFailed = false;
    notifyStatus();
  }
  try {
    await loadRawCapture(opts);
  } catch (e) {
    lastAttemptFailed = true;
    notifyStatus();
    throw e;
  }
  if (cache && cacheIsReal) return; // another caller already finished the rebuild
  indexEntries(); // forces the real rebuild now that the raw data is in hand
  notifyStatus();
}

/**
 * What app startup waits for. On the website that's only the small starter
 * file — enough for the home page's first screen — and the rest of the list
 * follows in the background once the page has settled
 * (`scheduleFullIndexLoad`), or straight away if something needs it first
 * (`requestFullIndex`). Native, and a website whose starter file can't be
 * read, load the whole list as before.
 */
export async function ensureIndexStarted(): Promise<void> {
  if (!fullWanted && !isRawCaptureLoaded() && (await loadStarterCapture())) {
    scheduleFullIndexLoad();
    return;
  }
  await ensureIndexLoaded();
}

let fullWanted = false;

/** From now on, startup (and a retry of it) loads the whole list rather than only the starter. */
export function wantFullIndex(): void {
  fullWanted = true;
}

/** How long after the page has loaded the rest of the list starts, so the first screen's photos go first. */
export const BACKGROUND_LOAD_DELAY_MS = 2500;
let scheduled = false;

/**
 * Starts the rest of the list once the first screen is done: after the
 * page's own load event, a short pause, and an idle moment. Fetched gently
 * (a few low-priority files at a time); `requestFullIndex` hurries it.
 */
export function scheduleFullIndexLoad(): void {
  if (scheduled || isRawCaptureLoaded() || typeof window === 'undefined') return;
  scheduled = true;
  const start = () => {
    void ensureIndexLoaded({ background: true }).catch(() => {});
  };
  const whenIdle = () => {
    const idle = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(start, { timeout: 2000 });
    else start();
  };
  const afterLoad = () => setTimeout(whenIdle, BACKGROUND_LOAD_DELAY_MS);
  if (typeof document === 'undefined' || document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
}

/**
 * Something on screen needs the whole list now (a search, a shop page, a
 * story's pieces): load it at full speed, or hurry the background load.
 * Never throws; a failure shows as `indexLoadStatus() === 'failed'`.
 */
export function requestFullIndex(): Promise<void> {
  fullWanted = true;
  if (isRawCaptureLoaded()) return Promise.resolve();
  return ensureIndexLoaded().catch(() => {});
}

/** Test seam: forget a recorded failure. */
export function resetIndexLoadStatus(): void {
  lastAttemptFailed = false;
}

/** Resolve an entry from a retailer URL — for a saved item whose id predates this index. */
export function indexEntryByUrl(url: string | undefined): IndexEntry | undefined {
  const handle = handleFromUrl(url);
  if (!handle) return undefined;
  return indexEntries().find((e) => e.handle === handle);
}

export function indexSize(): number {
  return indexEntries().length;
}
