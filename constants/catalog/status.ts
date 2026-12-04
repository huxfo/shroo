/**
 * Turning a product's own freshness into the status the UI labels it with.
 *
 * Kept next to the catalog rather than in `dataQuality` so that module stays
 * dependency-free, and kept out of the screens so every screen agrees.
 */

import type { DataStatus } from '@/constants/dataQuality';

import { FRESH_MS } from './live/cache';
import type { Product } from './product';

/**
 * How far to trust the retailer-sourced fields on *this* product.
 *
 * - `verified` — a shop confirmed it within {@link FRESH_MS}.
 * - `stale` — it did, but longer ago than that.
 * - `unavailable` — it never did, or the check failed, or there's nothing to ask.
 */
export function productStatus(p: Product, now = Date.now()): DataStatus {
  if (p.verifiedAt === undefined) return 'unavailable';
  return now - p.verifiedAt < FRESH_MS ? 'verified' : 'stale';
}

/** True when the product is still being checked for the first time. */
export function isAwaitingCheck(p: Product): boolean {
  return p.verifiedAt === undefined && !p.availability.known && p.availability.reason === 'not-checked';
}
