/**
 * Turns a fit profile from a passive suggestion (`sizeGuidance`, shown on a
 * listing) into something that actually changes what the feed shows — what
 * the user asked for, and what `FitCard`'s copy has claimed all along without
 * it being true.
 *
 * The honesty rule carried over unchanged from `constants/catalog/availability.ts`:
 * a product is only ever filtered OUT on a genuine, confirmed signal — the
 * shop has stated its size run and current stock, and the size that would fit
 * isn't in it. Every other case (no fit profile set, the shop hasn't answered
 * yet, an accessory with no size dimension, a free-text "usual size" that
 * doesn't even appear in what this shop publishes — a label-system mismatch,
 * not evidence of a bad fit) passes through unfiltered. Hiding something on a
 * guess would just be a quieter version of the fabricated-availability bug
 * this app was built to stop doing.
 */

import { isBuyable, type Availability, type Icon } from './catalog';
import { sizeGuidance, type Measurements } from './sizing';

export type FitProfileInput = {
  measurements?: Measurements;
  sizeTop?: string;
  sizeBottom?: string;
};

/** True when the profile carries nothing that could ever drive a filter. */
export function fitFilterActive(fit: FitProfileInput): boolean {
  return !!(fit.measurements?.chestCm || fit.measurements?.waistCm || fit.measurements?.footCm || fit.sizeTop || fit.sizeBottom);
}

export function fitsProfile(
  item: { title: string; brand: string; icon: Icon; availability: Availability },
  fit: FitProfileInput,
): boolean {
  if (!fitFilterActive(fit)) return true;
  if (!item.availability.known) return true;

  // The icon is already the category this product resolved to elsewhere in
  // the app (`constants/catalog/categories.ts`) — 'footsteps-outline' is
  // shoes and nothing else, so it's a reliable `isShoe` signal without a
  // second classification pass.
  const isShoe = item.icon === 'footsteps-outline';

  const guidance = sizeGuidance(
    { title: item.title, isShoe, sizeRun: item.availability.sizesAll },
    { measurements: fit.measurements, usualTop: fit.sizeTop, usualBottom: fit.sizeBottom },
    { brand: item.brand },
  );
  // null means either an accessory (no size dimension to judge) or no usable
  // input for this garment's dimension — not "doesn't fit".
  if (!guidance) return true;

  if (guidance.basis === 'usual-size') {
    const published = item.availability.sizesAll.some((s) => s.toUpperCase() === guidance.size.toUpperCase());
    if (!published) return true;
  }

  return isBuyable(guidance.size, item.availability);
}
