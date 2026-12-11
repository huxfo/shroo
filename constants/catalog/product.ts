/**
 * The product shape every screen renders.
 *
 * The important change from the old shape is that the trust-sensitive fields are
 * all **optional or explicit**, because the app's job is to show what a retailer
 * says — not to fill in the gaps when it says nothing:
 *
 * | field          | before                                   | now |
 * |----------------|------------------------------------------|-----|
 * | `price`        | always a string, from a stale capture    | optional; present only once a shop confirms it |
 * | stock          | `sizesInStock: string[]`, defaulted to the full run | `availability`, a union that can say "unknown" |
 * | `material`     | hashed from a hard-coded list            | optional; the retailer's own words or absent |
 * | `description`  | a per-category blurb                     | optional; the retailer's own copy or absent |
 * | `ethicalRating`| hashed to `A`–`D`                        | gone — it graded nothing |
 * | `fitsYou`      | 60% chance of `true`, by hash            | gone — it matched nothing |
 * | money          | `priceValue: number` — major units, no currency | `priceMinor: number` + `currency: string` (see `constants/money.ts`) |
 *
 * The money change matters beyond honesty: this catalogue's shops trade in
 * USD, GBP, AUD and EUR. Every price shown is converted to GBP at a real,
 * live rate before it ever reaches a `Product` (`constants/exchangeRates.ts`)
 * — `priceMinor`/`currency` here are already GBP, not whatever the shop
 * itself prices in. `currency` still travels on the object (rather than
 * being assumed) because a price with no confirmed rate yet simply has
 * neither field set, same as a price no shop has confirmed at all — the
 * field is proof the number is real GBP, not a label to disambiguate several
 * currencies downstream the way it originally was.
 *
 * `verifiedAt` is what lets the UI be honest about the rest: it's the moment a
 * retailer last confirmed this object, or absent if one never has.
 */

import type { Availability } from './availability';
import type { Icon } from './categories';

export type Product = {
  kind: 'product';
  id: string;
  /** Retailer id — matches `Retailer.id`. */
  storeId: string;
  title: string;
  brand: string;

  /**
   * The retailer's own stated department — present only where a shop
   * actually tags it per-product (see `constants/catalog/README.md`).
   * Absent means "not stated", never "unisex": don't read a missing value
   * as a claim either way. `'unisex'` means the shop tagged it for both.
   */
  gender?: 'women' | 'men' | 'unisex';

  /** Formatted current price in GBP, e.g. "£55.00". Absent until a shop confirms a price *and* a live GBP rate for its currency is in hand. Derived from `priceMinor` + `currency`. */
  price?: string;
  /** Integer minor units (pence) — the authoritative amount, already converted to GBP. Present iff `price` is. */
  priceMinor?: number;
  /** Always `"GBP"` when present — see `constants/exchangeRates.ts`. Present iff `price` is. */
  currency?: string;
  /**
   * The price when the catalogue was captured, in the shop's own currency —
   * used ONLY to put search results in price order before every shop has
   * been checked live. Never displayed: a shown price is always `price`.
   */
  capturedPrice?: { minor: number; currency: string };
  /** A "was" price, only when the retailer publishes a higher compare-at price. */
  wasPrice?: string;
  /** Integer minor units for `wasPrice`, same currency as `priceMinor`. */
  wasPriceMinor?: number;

  /** Retailer-stated colour. Absent when they don't state one. */
  color?: string;
  /** The size on a *saved* item — the user's choice, never a claim about stock. */
  size?: string;

  /** What we know about what's buyable, and when we last checked. Never optional. */
  availability: Availability;
  /** ms epoch a retailer last confirmed price/availability. Absent = never confirmed. */
  verifiedAt?: number;

  /**
   * Every size this product comes in, mapped to the shop's own numeric
   * variant id — what a cart permalink (`constants/catalog/live/shopify.ts`,
   * `cartPermalink`) addresses to add *that exact* line to the shop's real
   * cart. Present only once a shop has confirmed the product (same lifecycle
   * as `priceMinor`); absent otherwise, and absent for a product with no
   * size dimension (nothing to key by — its one variant id lives on
   * `singleVariantId` instead).
   */
  variantIdsBySize?: Record<string, number>;
  /** The variant id for a product with no size dimension — a bag, say. Mutually exclusive with `variantIdsBySize`. */
  singleVariantId?: number;

  /** Fibre content, in the retailer's own words. Absent when unstated. */
  material?: string;
  /** The retailer's product copy. Absent when they publish none. */
  description?: string;

  image: string;
  /** Extra retailer photos, when there's more than one. */
  images?: string[];
  /** Cosmetic placeholder colour behind a loading image. Not a product attribute. */
  tileColor: string;
  icon: Icon;
  productUrl: string;
};

export type FeedItem = Product;
export type Listing = Product;

/** A stable, cosmetic tile colour. Deterministic so a tile doesn't flicker on reload. */
const TILE_COLORS = ['#25403a', '#2e3d4e', '#4a3f2e', '#3a4a3a', '#4a3a3a', '#2f2f33', '#3d3547', '#37432f'];

export function hash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h;
}

export function tileColorFor(id: string): string {
  return TILE_COLORS[hash(`${id}:tile`) % TILE_COLORS.length];
}

/** True when a price has actually been confirmed by the shop. */
export function hasConfirmedPrice(p: Product): boolean {
  return typeof p.price === 'string' && p.verifiedAt !== undefined;
}
