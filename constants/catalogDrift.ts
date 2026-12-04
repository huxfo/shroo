import { getCatalogProduct, getRetailer, sizeState, unwrapId } from '@/constants/catalog';
import type { Product } from '@/constants/catalog';
import { isValidHttpUrl } from '@/constants/links';

/**
 * Detecting when a *saved* item no longer matches what the shop says — a dead
 * link, a moved price, a pulled listing, a size that sold out. Pure logic, kept
 * out of the shopping-list screen so it can be reasoned about and tested on its
 * own. The screen turns these flags into row badges.
 *
 * Every field distinguishes "changed" from "couldn't check". Saying nothing has
 * drifted when we simply failed to ask would be the same mistake as the invented
 * stock data this replaced: `priceMoved` and `sizeGone` are only ever set from a
 * confirmed read, and `checked` says whether there was one.
 */

/** The fields of a saved wardrobe item this check needs. */
export type SavedItemLike = {
  id: string;
  productUrl: string;
  brand: string;
  title: string;
  /** The price when it was saved. */
  price?: string;
  size?: string;
};

export type SavedItemStatus = {
  /** The saved link points somewhere openable. */
  linkOk: boolean;
  /** A retailer search URL to fall back to when the direct link is gone. */
  fallbackUrl?: string;
  /** Whether the shop has confirmed this item recently enough to compare against. */
  checked: boolean;
  /** The shop's current price, when it differs from the saved one. */
  currentPrice?: string;
  /** The listing is confirmed gone from the shop. */
  notListed: boolean;
  /** The saved size is confirmed sold out. Never set from an unchecked item. */
  sizeGone: boolean;
  /** Everything at the shop is confirmed sold out. */
  soldOut: boolean;
};

export function checkSavedItem(item: SavedItemLike): SavedItemStatus {
  const rid = unwrapId(item.id);
  const current: Product | undefined = getCatalogProduct(rid);
  const availability = current?.availability;
  const checked = !!current && current.verifiedAt !== undefined;

  return {
    linkOk: isValidHttpUrl(item.productUrl),
    fallbackUrl: getRetailer(item.brand)?.search(item.title),
    checked,
    currentPrice:
      checked && current?.price && item.price && current.price !== item.price ? current.price : undefined,
    notListed: !!availability && !availability.known && availability.reason === 'delisted',
    sizeGone: !!(checked && item.size && availability && sizeState(item.size, availability) === 'sold-out'),
    soldOut: !!(checked && availability?.known && !availability.inStock),
  };
}

/** "today" / "yesterday" / "3 days ago" / "2 months ago" / "1 year ago". */
export function relativeDay(ts: number, now: number = Date.now()): string {
  const d = Math.max(0, now - ts);
  const day = 86400000;
  if (d < day) return 'today';
  if (d < 2 * day) return 'yesterday';
  if (d < 30 * day) return `${Math.round(d / day)} days ago`;
  if (d < 365 * day) return `${Math.round(d / (30 * day))} months ago`;
  return `${Math.round(d / (365 * day))} years ago`;
}

/** "just now" / "4 min ago" / "2 h ago" — for a freshness stamp on a checked value. */
export function relativeTime(ts: number, now: number = Date.now()): string {
  const d = Math.max(0, now - ts);
  if (d < 45_000) return 'just now';
  if (d < 3_600_000) return `${Math.max(1, Math.round(d / 60_000))} min ago`;
  if (d < 86_400_000) return `${Math.round(d / 3_600_000)} h ago`;
  return relativeDay(ts, now);
}
