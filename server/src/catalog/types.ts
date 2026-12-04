import type { ShopifyStore } from '../../../constants/catalog/live/stores.ts';

/**
 * One product as the catalogue stores and serves it. Prices are integer
 * minor units in the shop's own currency. Stock follows the app's honesty
 * rule (`constants/catalog/availability.ts`): `null` means the shop didn't
 * say — never a guess.
 */
export type CatalogProduct = {
  id: string; // '<domain>:<shopify id>' — the same id the app uses
  source: string;
  retailerId: string;
  brand: string;
  handle: string;
  title: string;
  url: string;
  productType: string | null;
  category: string;
  wearable: boolean;
  gender: 'women' | 'men' | null;
  image: string;
  images: string[];
  currency: string;
  priceMinor: number | null;
  wasPriceMinor: number | null;
  color: string | null;
  sizes: string[];
  sizesInStock: string[] | null;
  inStock: boolean | null;
  shopCreatedAt: string | null;
  lastCheckedAt: string;
};

/**
 * Raised by a source that couldn't read a shop's whole list. Whatever it did
 * read is kept, but nothing is marked delisted — "we didn't get that far"
 * isn't "it's gone".
 */
export class SourceIncomplete extends Error {
  constructor(readonly retailerId: string, readonly status: 'throttled' | 'capped', message: string) {
    super(message);
    this.name = 'SourceIncomplete';
  }
}

/** The shop kept asking us to slow down and we've waited as long as we're willing to. */
export class SourceThrottled extends SourceIncomplete {
  constructor(retailerId: string) {
    super(retailerId, 'throttled', `${retailerId} kept rate-limiting us; stopped for this run`);
    this.name = 'SourceThrottled';
  }
}

/** The shop has more pages than the per-run limit (INGEST_MAX_PAGES). */
export class SourceCapped extends SourceIncomplete {
  constructor(retailerId: string, maxPages: number) {
    super(retailerId, 'capped', `${retailerId} has more than ${maxPages} pages; read the first ${maxPages}`);
    this.name = 'SourceCapped';
  }
}

/**
 * Where products come from. Today that's each shop's public Shopify
 * storefront (`sources/shopify.ts`); for a public launch it'll be licensed
 * affiliate feeds (Rakuten Advertising). Anything that can produce
 * `CatalogProduct`s page by page for a shop can plug in here — the ingest job,
 * the database and the API don't change.
 */
export interface CatalogSource {
  readonly id: string;
  /**
   * Every product the shop currently lists, a page at a time. Throws a
   * `SourceIncomplete` (throttled, or capped at the page limit) if it can't
   * finish — the ingest job then keeps what it got and marks nothing delisted.
   */
  pages(store: ShopifyStore, checkedAt: Date): AsyncIterable<CatalogProduct[]>;
  /**
   * One product, read on its own — for a hand-picked piece the shop-wide read
   * didn't reach. `null` if the shop no longer has it.
   */
  one?(store: ShopifyStore, handle: string, checkedAt: Date): Promise<CatalogProduct | null>;
}
