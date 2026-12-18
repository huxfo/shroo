/**
 * The live catalog provider.
 *
 * Browse and search come from the discovery index (`./index.ts`); **price and
 * stock come from the retailer, per product, on demand** (`./shopify.ts`). The
 * two halves are deliberately separate: discovery is rate-limited and slow,
 * confirmation is fast and cheap, and only confirmation produces a number we're
 * willing to show as fact.
 *
 * A product therefore moves through three states, and the UI can tell them
 * apart at any moment:
 *
 *   1. **indexed** — we know it exists. No price, `availability.known === false`
 *      with reason `not-checked`.
 *   2. **verified** — a shop answered within {@link FRESH_MS}. Real price, real
 *      per-size stock, `verifiedAt` set.
 *   3. **stale / unconfirmable** — it was verified a while ago, or the check
 *      failed, or the retailer has no readable source at all. The reason is
 *      carried on `availability` so the screen can say which.
 *
 * Nothing in here invents a value to fill state 1 or 3. That was the bug.
 */

import { reportError } from '@/constants/errorReporting';
import { convertToGBPMinor, exchangeRatesNeeded, hydrateExchangeRates } from '@/constants/exchangeRates';

/** Rates only when a shown shop prices in something other than pounds (none do today). */
const ratesIfNeeded = (): Promise<void> => (exchangeRatesNeeded() ? hydrateExchangeRates() : Promise.resolve());
import { formatMoney } from '@/constants/money';
import { RETAILERS, retailerFor } from '@/constants/retailers';

import { unknownAvailability, type Availability } from '../availability';
import { iconFor } from '../categories';
import { hash, tileColorFor, type Product } from '../product';
import type {
  BrowseOptions,
  CatalogProvider,
  ProductIssueReport,
  RevalidateResult,
  SearchOptions,
} from '../types';
import { buyPermalink } from './buyLinks';
import { cacheGet, cacheHydrate, cachePut, FRESH_MS, isFresh } from './cache';
import { ensureIndexLoaded, ensureIndexStarted, indexEntries, indexEntry, indexEntryByUrl, indexSize, isIndexReady, type IndexEntry } from './index';
import {
  cartPermalink,
  colorOf,
  descriptionOf,
  fetchCurrency,
  fetchProduct,
  handleFromUrl,
  hasLiveSource,
  materialOf,
  priceOf,
  ProductDelisted,
  singleVariantId,
  storeBase,
  storeFor,
  trustedAvailabilityOf,
  variantIdForProduct,
  variantIdsBySize,
  type RawProduct,
  type ShopifyStore,
} from './shopify';

/** Confirmed per shop at startup; falls back to the configured guess. */
const currencies = new Map<string, string>();

/** The ISO 4217 code a store trades in — confirmed, or the configured fallback. */
function currencyOf(store: ShopifyStore): string {
  return currencies.get(store.domain) ?? store.currency;
}

// ---------------------------------------------------------------------------
//  index entry → Product
// ---------------------------------------------------------------------------

/** State 1: we know it exists and nothing more. */
function indexedProduct(entry: IndexEntry): Product {
  return {
    kind: 'product',
    id: entry.id,
    storeId: entry.store.retailerId,
    title: entry.title,
    brand: entry.store.brand,
    gender: entry.gender,
    availability: unknownAvailability('not-checked'),
    image: entry.image,
    images: entry.images,
    tileColor: tileColorFor(entry.id),
    icon: iconFor(entry.productType, entry.title),
    productUrl: entry.productUrl,
    capturedPrice: entry.capturedPrice,
  };
}

/** State 2: a shop just told us. Every value here came off that response. */
function verifiedProduct(entry: IndexEntry, raw: RawProduct, at: number): Product {
  const store = entry.store;
  const priced = priceOf(raw);
  const availability = trustedAvailabilityOf(store, raw, at);
  const nativeCurrency = priced ? currencyOf(store) : undefined;
  // Every price shown is GBP, whatever the shop itself trades in — see
  // `constants/exchangeRates.ts`. No rate for this currency yet (the fetch
  // hasn't landed, or failed) means no price yet either: the same honesty
  // rule as everywhere else here, never a number under the wrong currency.
  const priceMinor =
    priced && nativeCurrency ? convertToGBPMinor(priced.priceMinor, nativeCurrency) : undefined;
  const wasPriceMinor =
    priced?.wasPriceMinor !== undefined && nativeCurrency
      ? convertToGBPMinor(priced.wasPriceMinor, nativeCurrency)
      : undefined;
  const currency = priceMinor !== undefined ? 'GBP' : undefined;
  const bySize = variantIdsBySize(raw);

  return {
    kind: 'product',
    id: entry.id,
    storeId: store.retailerId,
    title: raw.title || entry.title,
    brand: store.brand,
    gender: entry.gender,
    price: priceMinor !== undefined ? formatMoney(priceMinor, 'GBP') : undefined,
    priceMinor,
    currency,
    wasPrice: wasPriceMinor !== undefined ? formatMoney(wasPriceMinor, 'GBP') : undefined,
    wasPriceMinor,
    color: colorOf(raw),
    availability,
    verifiedAt: at,
    material: materialOf(raw),
    description: descriptionOf(raw),
    // For `cartPermalink` — see `constants/catalog/live/shopify.ts`. Only one
    // of these is ever meaningful for a given product (a size dimension or
    // not), but both are cheap to compute and harmless to carry either way.
    variantIdsBySize: Object.keys(bySize).length ? bySize : undefined,
    singleVariantId: singleVariantId(raw),
    // Prefer live images; fall back to the indexed ones if the shop sent none.
    image: raw.images[0] ?? entry.image,
    images: raw.images.length > 1 ? raw.images.slice(0, 6) : entry.images,
    tileColor: tileColorFor(entry.id),
    icon: iconFor(raw.productType ?? entry.productType, raw.title || entry.title),
    productUrl: `${storeBase(store)}/products/${raw.handle}`,
    capturedPrice: entry.capturedPrice,
  };
}

/**
 * The best we can say about an id right now, without going to the network.
 * A cached answer is kept past {@link FRESH_MS} but downgraded: the price it
 * carries is removed and availability becomes `not-checked`, so a stale read can
 * never masquerade as a current one.
 */
function fromCacheOrIndex(entry: IndexEntry, now: number): Product {
  const cached = cacheGet(entry.id);
  if (!cached) return indexedProduct(entry);
  if (isFresh(cached, now)) return cached.product;

  const stale = cached.product;
  return {
    ...stale,
    price: undefined,
    priceMinor: undefined,
    currency: undefined,
    wasPrice: undefined,
    wasPriceMinor: undefined,
    // A stale variant id is exactly as dangerous as a stale price: the shop
    // may have discontinued or replaced it since. Same lifecycle, same rule.
    variantIdsBySize: undefined,
    singleVariantId: undefined,
    availability: unknownAvailability(
      'not-checked',
      stale.availability.known ? stale.availability.sizesAll : stale.availability.sizesSeen,
      stale.verifiedAt,
    ),
    verifiedAt: undefined,
  };
}

// ---------------------------------------------------------------------------
//  Retailers with no readable source
// ---------------------------------------------------------------------------

/**
 * A saved item from a shop we can't read (H&M, Zara). It still has to resolve —
 * the user saved it and deep links to it — but it resolves to an object that
 * says plainly that nothing about it can be confirmed, and carries no price.
 */
export function unverifiableProduct(partial: {
  id: string;
  title: string;
  brand: string;
  storeId?: string;
  image: string;
  images?: string[];
  productUrl: string;
  sizesSeen?: string[];
  seenAt?: number;
}): Product {
  return {
    kind: 'product',
    id: partial.id,
    storeId: partial.storeId ?? retailerFor(partial.brand)?.id ?? 'unknown',
    title: partial.title,
    brand: partial.brand,
    availability: unknownAvailability('no-live-source', partial.sizesSeen, partial.seenAt),
    image: partial.image,
    images: partial.images,
    tileColor: tileColorFor(partial.id),
    icon: iconFor(undefined, partial.title),
    productUrl: partial.productUrl,
  };
}

// ---------------------------------------------------------------------------
//  Search / browse over the index
// ---------------------------------------------------------------------------

const STOP = new Set(['the', 'a', 'an', 'with', 'and', 'in', 'of', 'for', 'to', 'my', 'your']);

function termsOf(query: string, descriptors: string[]): string[] {
  return [query, ...descriptors]
    .join(' ')
    .toLowerCase()
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP.has(t));
}

/**
 * A fresh salt per app launch / page load, so browse shows a different
 * random selection of products on every visit — but stays put for the rest
 * of that visit, so a re-render never reshuffles a feed someone's scrolling.
 */
const BROWSE_SALT = `:browse:${Math.random().toString(36).slice(2)}`;

function shuffled<T extends { id: string }>(items: T[], salt: string): T[] {
  return [...items].sort((a, b) => hash(a.id + salt) - hash(b.id + salt));
}

// ---------------------------------------------------------------------------
//  The provider
// ---------------------------------------------------------------------------

const reports: ProductIssueReport[] = [];
const reported = new Set<string>();

/** In-flight revalidations, so a screenful of tiles asking at once makes one request each. */
const inFlight = new Map<string, Promise<RevalidateResult>>();

/**
 * Never show "sold out" on one reading. Saying something is gone when it's on
 * the shelf costs the shop a sale and the shopper a find, so any reading with
 * a sold-out size (or the whole product sold out) is asked again, straight
 * away, for an uncached copy — and the fresher answer wins. If that second
 * look can't get through, a fully sold-out first reading is reported as
 * "couldn't confirm" rather than as sold out; a partly sold-out one keeps its
 * in-stock sizes (those were real) and its sold-out sizes stand.
 *
 * In-stock readings are shown straight away, so browsing costs nothing extra.
 */
async function confirmSoldOut(entry: IndexEntry, first: Product, at: number): Promise<Product> {
  const a = first.availability;
  const anySoldOut = a.known && (!a.inStock || a.sizesInStock.length < a.sizesAll.length);
  if (!anySoldOut) return first;
  try {
    const again = await fetchProduct(entry.store, entry.handle, { fresh: true });
    return verifiedProduct(entry, again, Date.now());
  } catch (e) {
    if (e instanceof ProductDelisted) throw e;
    if (a.known && !a.inStock) {
      return { ...first, availability: unknownAvailability('check-failed', a.sizesAll, at) };
    }
    return first;
  }
}

async function doRevalidate(id: string): Promise<RevalidateResult> {
  let entry = indexEntry(id);
  // Opened straight onto a page that checks prices (the shopping list, say),
  // the product list may still be downloading. Wait for it rather than
  // reporting "couldn't check" for a product that's simply not loaded yet.
  if (!entry && !isIndexReady()) {
    try {
      await ensureIndexLoaded();
    } catch {
      // Falls through to "not checked" below; the page shows its own load error.
    }
    entry = indexEntry(id);
  }
  if (!entry) return { ok: false, reason: hasLiveSource(id) ? 'not-checked' : 'no-live-source' };

  const at = Date.now();
  try {
    // Belt-and-braces alongside `hydrate()` above: a product can't price in
    // GBP without a rate in hand, so make sure one's there (a no-op once it
    // already is) rather than depend on startup order alone.
    const [raw] = await Promise.all([fetchProduct(entry.store, entry.handle), ratesIfNeeded()]);
    const product = await confirmSoldOut(entry, verifiedProduct(entry, raw, at), at);
    cachePut(product, at);
    return { ok: true, product };
  } catch (e) {
    if (e instanceof ProductDelisted) {
      const gone: Product = {
        ...fromCacheOrIndex(entry, at),
        availability: unknownAvailability('delisted'),
        price: undefined,
        priceMinor: undefined,
        currency: undefined,
        wasPrice: undefined,
        wasPriceMinor: undefined,
        // Explicit, not just inherited from a possibly-still-"fresh" cached
        // copy via the spread above: a 404 just confirmed this listing is
        // gone, so any variant id it carried is confirmed gone with it —
        // never offered to a cart permalink.
        variantIdsBySize: undefined,
        singleVariantId: undefined,
        verifiedAt: undefined,
      };
      cachePut(gone, at);
      return { ok: false, reason: 'delisted' };
    }
    reportError(e, { scope: 'catalog', detail: { op: 'revalidate', id } });
    return { ok: false, reason: 'check-failed' };
  }
}

export const liveCatalog: CatalogProvider = {
  info: {
    id: 'live-shopify',
    kind: 'live',
    status: 'verified',
    label: 'live retailer data',
    disclaimer:
      'Prices and sizes are read from each shop when you open an item, then converted to GBP at a live exchange rate if the shop prices in another currency. Anything we could not check is marked unconfirmed rather than guessed.',
  },

  browse: (options?: BrowseOptions) => {
    const now = Date.now();
    const all = shuffled(indexEntries(), BROWSE_SALT).slice(0, options?.limit ?? 160);
    return all.map((e) => fromCacheOrIndex(e, now));
  },

  // Newest-first by the shop's own `created_at` — deterministic; a screen
  // that wants a fresh shuffle each visit does that itself over this list,
  // same split as `recommendedFeed` layering its own blend over `browse`.
  newArrivals: (options?: BrowseOptions) => {
    const now = Date.now();
    const dated = indexEntries()
      .filter((e) => e.createdAt !== undefined)
      .sort((a, b) => b.createdAt! - a.createdAt!)
      .slice(0, options?.limit ?? 300);
    return dated.map((e) => fromCacheOrIndex(e, now));
  },

  search: (query: string, options?: SearchOptions) => {
    const now = Date.now();
    const terms = termsOf(query, options?.descriptors ?? []);
    const entries = indexEntries();
    if (!terms.length) return liveCatalog.browse({ limit: options?.limit });

    // A query with nothing matching returns nothing — not a random grab-bag
    // standing in as if it were relevant. The feed's own "nothing matched"
    // state (see `app/(tabs)/index.tsx`) exists specifically to say so.
    const hits = entries
      .map((e) => {
        const hay = `${e.title} ${e.productType ?? ''}`.toLowerCase();
        // A shop's name counts only as whole words, so "black" doesn't match every piece from Blackhorse Lane.
        const brandWords = e.store.brand.toLowerCase().split(/[^a-z0-9&']+/);
        return { e, score: terms.reduce((n, t) => n + (hay.includes(t) || brandWords.includes(t) ? 1 : 0), 0) };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || hash(a.e.id) - hash(b.e.id))
      .map((x) => x.e);

    const limited = options?.limit ? hits.slice(0, options.limit) : hits;
    return limited.map((e) => fromCacheOrIndex(e, now));
  },

  getProduct: (id: string) => {
    const entry = indexEntry(id);
    if (entry) return fromCacheOrIndex(entry, Date.now());
    const cached = cacheGet(id);
    return cached?.product;
  },

  listRetailers: () => RETAILERS.filter((r) => hasLiveSource(r.id)),
  getRetailer: (key: string) => retailerFor(key),

  reportProduct: (report: ProductIssueReport) => {
    const key = `${report.productId}::${report.issue}`;
    if (reported.has(key)) return;
    reported.add(key);
    reports.push(report);
    // A reported item is worth re-reading: the user is telling us it's wrong.
    void doRevalidate(report.productId);
  },

  canVerify: (retailerKey: string) => hasLiveSource(retailerKey),

  revalidate: (id: string) => {
    const existing = inFlight.get(id);
    if (existing) return existing;
    const run = doRevalidate(id).finally(() => inFlight.delete(id));
    inFlight.set(id, run);
    return run;
  },

  hydrate: async () => {
    await cacheHydrate();
    // The index has to actually be loaded before there's anything to read a
    // store list out of — a no-op on native, where it already is; on web it's
    // the small starter file from `./catalogData.web.ts`, with the rest of
    // the list following in the background (`ensureIndexStarted`). Runs alongside the exchange-rate
    // fetch, which doesn't depend on it.
    await Promise.all([ratesIfNeeded(), ensureIndexStarted()]);
    // Confirm each shop's trading currency once, so a price is never shown with
    // the wrong symbol. Failures keep the configured fallback.
    await Promise.all(
      indexEntries()
        .map((e) => e.store)
        .filter((s, i, all) => all.findIndex((x) => x.domain === s.domain) === i)
        .map(async (store) => {
          try {
            currencies.set(store.domain, await fetchCurrency(store));
          } catch {
            /* keep the fallback */
          }
        }),
    );
  },

  cartLinkFor: (retailerKey, lines) => {
    const store = storeFor(retailerKey);
    if (!store) return undefined;

    const resolved: { variantId: number; quantity: number }[] = [];
    const excluded: Product[] = [];
    for (const { product, quantity } of lines) {
      // A line from a different retailer than asked for is a caller bug, not
      // something to silently fold in — excluded, same as anything else that
      // can't go on this link.
      const vid = product.storeId === retailerKey ? variantIdForProduct(product) : undefined;
      if (vid === undefined) excluded.push(product);
      else resolved.push({ variantId: vid, quantity });
    }

    // Shopify's newer buy link where the shop has one (see `./buyLinks.ts`), else the older cart link.
    const url = buyPermalink(store.domain, resolved) ?? cartPermalink(store, resolved);
    return url ? { url, excluded } : undefined;
  },
};

/** Resolve a saved item's id or URL back to an index entry. */
export function liveEntryFor(idOrUrl: string): IndexEntry | undefined {
  return indexEntry(idOrUrl) ?? indexEntryByUrl(idOrUrl);
}

export function liveCatalogSize(): number {
  return indexSize();
}

export function liveReportedIssues(): readonly ProductIssueReport[] {
  return reports;
}

export { FRESH_MS, handleFromUrl, hasLiveSource, storeFor };
export type { Availability };
