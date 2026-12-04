import type { DataStatus } from '@/constants/dataQuality';

import type { UnknownReason } from './availability';
import type { Product } from './product';

export type { Product, FeedItem, Listing } from './product';

export type ProviderKind = 'demo' | 'live';

/** What a provider is and how far to trust it. Surfaced in copy. */
export type CatalogInfo = {
  id: string;
  kind: ProviderKind;
  /**
   * How far the provider's *own* data can be trusted at best. A live provider is
   * `verified`, but that is a ceiling, not a promise: an individual product is
   * only verified when it carries a `verifiedAt`, and its `availability` says so
   * directly. Screens should prefer the per-product signal to this one.
   */
  status: DataStatus;
  label: string;
  /** One sentence on what the data is and isn't — shown near prices/stock. */
  disclaimer: string;
  /** ISO date the data was captured, when it's a snapshot rather than live. */
  capturedAt?: string;
};

/** Retailer metadata. `search` is the fallback when a product's own link dies. */
export type Retailer = {
  id: string;
  name: string;
  home: string;
  search: (query: string) => string;
};

export type BrowseOptions = { limit?: number };
export type SearchOptions = { descriptors?: string[]; limit?: number };

export type ProductIssue = 'unavailable' | 'price-changed' | 'link-broken' | 'other';

export type ProductIssueReport = {
  productId: string;
  issue: ProductIssue;
  note?: string;
  /** What the app was showing when the problem was spotted, for comparison upstream. */
  seen?: { price?: string; url?: string };
};

/** The outcome of asking a retailer about one product, right now. */
export type RevalidateResult =
  | { ok: true; product: Product }
  | { ok: false; reason: UnknownReason };

/**
 * A real link to the retailer's *own* cart/checkout, pre-loaded with every
 * line that could be resolved to an exact variant. `excluded` names what
 * couldn't — an item whose live check failed, or whose saved size the shop no
 * longer carries — so the caller can say so rather than silently buying less
 * than the shopper thinks they're buying. `undefined` only when *nothing*
 * could be resolved; a non-empty `excluded` with a real `url` is a success
 * with a caveat, not a failure.
 */
export type CartLink = { url: string; excluded: Product[] };

/**
 * The catalog boundary. Every screen and context talks to a `CatalogProvider`
 * through `@/constants/catalog`, never to a data file or a retailer directly.
 *
 * **The synchronous methods are a cache read, not a network call.** They answer
 * immediately with whatever is known — which may be "we know this exists and
 * nothing else". The one method that talks to a retailer is `revalidate`, and
 * it's explicitly async because a screen has to be able to render the unverified
 * state first and update when the answer lands.
 *
 * That split is what keeps the honesty property: a screen can't accidentally
 * present unverified data as verified, because the unverified object simply has
 * no price on it and an `availability` that says `known: false`.
 */
export type CatalogProvider = {
  readonly info: CatalogInfo;

  /** A slice of the catalogue for the discover feed. Unverified unless cached. */
  browse(options?: BrowseOptions): Product[];

  /**
   * The most recently added products across every retailer, newest first —
   * from the shop's own `created_at`, not a guess. Unisex by design: it's not
   * filtered by department, so a screen showing it should not re-filter it
   * either. Absent/empty when a provider has no capture date to sort by
   * rather than a fabricated order.
   */
  newArrivals?(options?: BrowseOptions): Product[];

  /** Ranked matches for a query plus optional detail terms. Unverified unless cached. */
  search(query: string, options?: SearchOptions): Product[];

  /** One product by catalogue id, or undefined if this provider doesn't carry it. */
  getProduct(id: string): Product | undefined;

  /** Every retailer this provider can actually read. */
  listRetailers(): Retailer[];

  /** Retailer metadata by id or by the `brand` string on a Product. */
  getRetailer(key: string): Retailer | undefined;

  /**
   * Signal that a product looks stale or gone — a dead link, a moved price, a
   * listing that no longer resolves. Fire-and-forget and idempotent.
   */
  reportProduct(report: ProductIssueReport): void;

  /**
   * Ask the retailer about one product now. Resolves with a verified Product, or
   * the reason it couldn't be confirmed — never with a guess. Callers render the
   * reason; they don't substitute a default.
   */
  revalidate?(id: string): Promise<RevalidateResult>;

  /** Whether this provider can ever confirm a given retailer's data. */
  canVerify?(retailerKey: string): boolean;

  /** One-time startup work (load caches, confirm currencies). Safe to await repeatedly. */
  hydrate?(): Promise<void>;

  /**
   * A link to buy every one of these lines from one retailer in a single trip
   * to *their* checkout — not a payment Shroo takes or processes; see
   * `CartLink`. `retailerKey` is the id every line's `product.storeId`
   * shares; a provider with no such mechanism (or one asked to mix
   * retailers) returns `undefined`. Optional because it's inherently
   * provider-specific — today's live provider implements it via each shop's
   * own Shopify cart permalink, which a different kind of provider might not
   * have an equivalent of at all.
   */
  cartLinkFor?(retailerKey: string, lines: { product: Product; quantity: number }[]): CartLink | undefined;
};
