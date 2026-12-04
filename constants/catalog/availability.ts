/**
 * What Shroo actually knows about whether something can be bought.
 *
 * The rule this module exists to enforce: **an unknown is never rendered as a
 * yes.** Before this existed, a product with no recorded stock data got every
 * size marked available and a product with no size data at all got an invented
 * size run — so "unknown" and "all in stock" looked identical to a shopper.
 *
 * Availability is therefore a tagged union, not a pair of arrays. There is no
 * way to read a size list off it without first answering "do we know?", and the
 * unknown branch carries *why* we don't know, so the UI can say the honest thing
 * ("we can't check this retailer" vs "couldn't reach the shop just now").
 */

export type UnknownReason =
  /** This retailer publishes no machine-readable stock we're able to read. */
  | 'no-live-source'
  /** We have a live source for it but haven't asked yet. */
  | 'not-checked'
  /** We asked and the request failed — offline, blocked, or rate-limited. */
  | 'check-failed'
  /** The retailer no longer serves this product at all. */
  | 'delisted';

export type Availability =
  | {
      known: true;
      /** The retailer's own size run, in the retailer's order. Empty = no size dimension. */
      sizesAll: string[];
      /** The subset the retailer currently reports as buyable. Empty = fully sold out. */
      sizesInStock: string[];
      /** Whether anything at all can be bought right now. */
      inStock: boolean;
      /** ms epoch when the retailer last confirmed this. */
      checkedAt: number;
    }
  | {
      known: false;
      reason: UnknownReason;
      /**
       * A size run we have *seen* but cannot confirm is buyable — e.g. from the
       * bundled snapshot. Render it as unconfirmed or not at all; never as stock.
       */
      sizesSeen?: string[];
      /** ms epoch the `sizesSeen` run was captured, if known. */
      seenAt?: number;
    };

export function knownAvailability(
  sizesAll: string[],
  sizesInStock: string[],
  checkedAt: number,
  /** For products with no size dimension, availability is the product-level flag. */
  productInStock?: boolean,
): Availability {
  const inStock = sizesAll.length === 0 ? productInStock === true : sizesInStock.length > 0;
  return { known: true, sizesAll, sizesInStock, inStock, checkedAt };
}

export function unknownAvailability(
  reason: UnknownReason,
  sizesSeen?: string[],
  seenAt?: number,
): Availability {
  const seen = sizesSeen?.filter(Boolean);
  return { known: false, reason, sizesSeen: seen?.length ? seen : undefined, seenAt };
}

export type SizeState = 'in-stock' | 'sold-out' | 'unknown';

/** The state of one size. Unknown availability makes *every* size unknown — not available. */
export function sizeState(size: string, a: Availability): SizeState {
  if (!a.known) return 'unknown';
  const hit = (list: string[]) => list.some((s) => s.toLowerCase() === size.trim().toLowerCase());
  if (hit(a.sizesInStock)) return 'in-stock';
  if (hit(a.sizesAll)) return 'sold-out';
  return 'unknown';
}

/** The sizes a picker should offer, with each one's state. Empty when we know nothing. */
export function sizeOptions(a: Availability): { size: string; state: SizeState }[] {
  const run = a.known ? a.sizesAll : (a.sizesSeen ?? []);
  return run.map((size) => ({ size, state: sizeState(size, a) }));
}

/** True only when the retailer has confirmed this exact size is buyable. */
export function isBuyable(size: string | undefined, a: Availability): boolean {
  if (!size) return a.known && a.inStock;
  return sizeState(size, a) === 'in-stock';
}

/** One plain sentence for the UI. Never implies availability we don't have. */
export function availabilityBlurb(a: Availability, retailerName?: string): string {
  const shop = retailerName ?? 'the shop';
  if (a.known) {
    if (a.sizesAll.length === 0) {
      return a.inStock ? `In stock at ${shop}.` : `Sold out at ${shop}.`;
    }
    if (a.sizesInStock.length === 0) return `Every size is sold out at ${shop}.`;
    if (a.sizesInStock.length === a.sizesAll.length) return `All sizes in stock at ${shop}.`;
    return `${a.sizesInStock.length} of ${a.sizesAll.length} sizes in stock at ${shop}.`;
  }
  switch (a.reason) {
    case 'no-live-source':
      return `Shroo can't check stock at ${shop} — open the shop's page to see what's available.`;
    case 'check-failed':
      return `Couldn't reach ${shop} to check stock. Check the shop's own page.`;
    case 'delisted':
      return `${shop} no longer lists this item.`;
    case 'not-checked':
    default:
      return `Stock not checked yet.`;
  }
}
