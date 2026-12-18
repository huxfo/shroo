import { reportError } from '@/constants/errorReporting';

import { liveCatalog } from './live/liveProvider';
import { wantFullIndex } from './live/index';
import type { Product } from './product';
import type {
  BrowseOptions,
  CartLink,
  CatalogInfo,
  CatalogProvider,
  ProductIssueReport,
  Retailer,
  RevalidateResult,
  SearchOptions,
} from './types';

/**
 * The catalog boundary.
 *
 * Screens and contexts import from `@/constants/catalog` only. They never touch
 * a retailer, a JSON file or `retailers` directly. The active provider reads
 * price and stock from the shops themselves (`./live/liveProvider`); swapping it
 * for a licensed feed is `setCatalog(nextProvider)` and nothing else.
 *
 * See `./README.md` for the layout and how to add a live provider.
 */

export * from './types';
// The availability model: the `Availability` union plus the helpers that read it.
export * from './availability';
export { hash, hasConfirmedPrice, tileColorFor } from './product';
export { CATEGORY_ICON, categoryFor, iconFor } from './categories';
export type { Category, Icon } from './categories';
export { liveCatalog, liveReportedIssues, unverifiableProduct } from './live/liveProvider';
export { FRESH_MS } from './live/cache';
export { isAwaitingCheck, productStatus } from './status';
export {
  UNVERIFIABLE_BRANDS,
  isIndexReady as isCatalogIndexReady,
  subscribeIndexStatus as subscribeCatalogIndexReady,
  indexLoadStatus as catalogLoadStatus,
  subscribeIndexStatus as subscribeCatalogLoadStatus,
  hasIndexPreview as hasCatalogPreview,
  indexPreviewVersion as catalogPreviewVersion,
  preloadEntryShop as preloadCatalogEntry,
  requestFullIndex as requestFullCatalog,
  type IndexLoadStatus as CatalogLoadStatus,
} from './live/index';

// --- active provider ---------------------------------------------------------

let provider: CatalogProvider = liveCatalog;

/** Swap the catalog implementation (a test double, or a future licensed feed). */
export function setCatalog(next: CatalogProvider): void {
  provider = next;
}

export function getCatalog(): CatalogProvider {
  return provider;
}

/** What the active data is and how far to trust it — for UI labels. */
export function catalogInfo(): CatalogInfo {
  return provider.info;
}

// --- id handling ------------------------------------------------------------

/**
 * Strip a `tag:<handle>:<i>:` wrapper (a creator-tagged copy) down to the real
 * catalogue id. Anything else is returned unchanged.
 */
export function unwrapId(rawId: string): string {
  return rawId.startsWith('tag:') ? rawId.split(':').slice(3).join(':') : rawId;
}

// --- supplementary sources -------------------------------------------------

type ProductSource = (id: string) => Product | undefined;
const supplementarySources: ProductSource[] = [];

/**
 * Register another place products can be resolved from. The wardrobe registers
 * itself so a saved item still opens from a deep link / cold reload even if it
 * has dropped out of the browse catalogue. Returns an unregister function.
 */
export function registerProductSource(source: ProductSource): () => void {
  supplementarySources.push(source);
  return () => {
    const i = supplementarySources.indexOf(source);
    if (i >= 0) supplementarySources.splice(i, 1);
  };
}

// --- operations ------------------------------------------------------------

/**
 * A provider call that must not crash a screen. A demo provider reading bundled
 * data never throws; a live provider might (a bad cache, a failed hydrate). On
 * failure we report it and return the fallback — the discover feed turns an
 * empty browse into its "catalog unavailable" state.
 */
function safely<T>(op: string, fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (e) {
    reportError(e, { scope: 'catalog', detail: { op, provider: provider.info.id } });
    return fallback;
  }
}

export function browseProducts(options?: BrowseOptions): Product[] {
  return safely('browse', () => provider.browse(options), []);
}

/** Newest-first across every retailer. `[]` if the active provider has no recency data. */
export function newArrivalProducts(options?: BrowseOptions): Product[] {
  return safely('newArrivals', () => provider.newArrivals?.(options) ?? [], []);
}

export function searchProducts(query: string, options?: SearchOptions): Product[] {
  return safely('search', () => provider.search(query, options), []);
}

/**
 * Look an id up in the active catalogue only (ignores the supplementary
 * sources). Use this for "is this still listed / has the price moved" checks.
 */
export function getCatalogProduct(rawId: string): Product | undefined {
  return safely('getProduct', () => provider.getProduct(unwrapId(rawId)), undefined);
}

/**
 * Resolve any id to a renderable Product — the catalogue first, then registered
 * sources (the wardrobe). For `tag:`-wrapped ids the wrapper id is kept on the
 * result so save-state stays consistent.
 */
export function resolveProduct(rawId: string | undefined | null): Product | undefined {
  if (!rawId) return undefined;

  const fromCatalogue = safely('getProduct', () => provider.getProduct(unwrapId(rawId)), undefined);
  if (fromCatalogue) {
    return fromCatalogue.id === rawId ? fromCatalogue : { ...fromCatalogue, id: rawId };
  }

  const unwrapped = unwrapId(rawId);
  for (const source of supplementarySources) {
    try {
      const hit = source(rawId) ?? (unwrapped !== rawId ? source(unwrapped) : undefined);
      if (hit) return hit;
    } catch (e) {
      reportError(e, { scope: 'catalog', detail: { op: 'supplementarySource' } });
    }
  }
  return undefined;
}

export function listRetailers(): Retailer[] {
  return safely('listRetailers', () => provider.listRetailers(), []);
}

/** Retailer metadata by id or by the `brand` string on a Product. */
export function getRetailer(key: string): Retailer | undefined {
  return safely('getRetailer', () => provider.getRetailer(key), undefined);
}

/** Report a product that looks stale or gone. Idempotent, fire-and-forget. */
export function reportProductData(report: ProductIssueReport): void {
  try {
    provider.reportProduct(report);
  } catch (e) {
    reportError(e, { scope: 'catalog', detail: { op: 'reportProduct' } });
  }
}

// --- verification ------------------------------------------------------------

/**
 * Ask the retailer about one product now.
 *
 * Returns a *reason* rather than a fallback when it can't confirm — the caller's
 * job is to show that reason, never to substitute the last thing we knew. A
 * provider with no `revalidate` (a test double, a licensed feed that's always
 * current) reports `no-live-source`, which reads correctly in the UI.
 */
export function revalidateProduct(id: string): Promise<RevalidateResult> {
  if (!provider.revalidate) return Promise.resolve({ ok: false, reason: 'no-live-source' });
  return provider.revalidate(unwrapId(id)).catch((e) => {
    reportError(e, { scope: 'catalog', detail: { op: 'revalidate', id } });
    return { ok: false, reason: 'check-failed' as const };
  });
}

/** Whether the active provider could ever confirm this retailer's data. */
export function canVerifyRetailer(retailerKey: string): boolean {
  return provider.canVerify?.(retailerKey) ?? false;
}

/** One-time provider startup. Never throws; a failure just leaves less cached. */
let hydrating: Promise<void> | null = null;

/**
 * Loads what the catalogue needs at startup (the product list, exchange
 * rates, cached reads). Never throws: a failure is reported, and — for the
 * product list — recorded as `catalogLoadStatus() === 'failed'`, which the
 * screens show with a retry. Calls while one is already running share it.
 */
export function hydrateCatalog(): Promise<void> {
  if (!provider.hydrate) return Promise.resolve();
  if (!hydrating) {
    hydrating = provider
      .hydrate()
      .catch((e) => {
        reportError(e, { scope: 'catalog', detail: { op: 'hydrate' } });
      })
      .finally(() => {
        hydrating = null;
      });
  }
  return hydrating;
}

/**
 * "Try again" after the product list failed to load: actually downloads it
 * again (the catalogue server first if one's configured, then the bundled
 * list — see `live/catalogData.web.ts`), rather than just re-rendering.
 */
export function retryCatalog(): Promise<void> {
  wantFullIndex();
  return hydrateCatalog();
}

/**
 * A link to buy every one of these lines from one retailer in one trip to
 * *their* checkout — see `CartLink`. `undefined` when the provider has no
 * such mechanism for this retailer, or none of the lines could be resolved;
 * never throws, matching every other boundary call.
 */
export function cartLinkFor(retailerKey: string, lines: { product: Product; quantity: number }[]): CartLink | undefined {
  try {
    return provider.cartLinkFor?.(retailerKey, lines);
  } catch (e) {
    reportError(e, { scope: 'catalog', detail: { op: 'cartLinkFor', retailerKey } });
    return undefined;
  }
}
