/**
 * What the shop pages do with your sizes: a piece drops out only when the
 * shop has answered with its live size list and stock, and neither your size
 * nor the one either side of it can be bought (`constants/fit/yourSize.ts`).
 *
 * Every other case passes through: no sizes given, the shop hasn't answered
 * yet, an accessory, labels that can't be read. Hiding something on a guess
 * would just be a quieter version of the made-up-availability bug this app
 * was built to stop.
 */

import type { Product } from './catalog';
import { hasEverydaySizes, yourSize, type EverydaySizes, type YourSize } from './fit/yourSize';
import { departmentsOf } from './shopping';

export type { EverydaySizes } from './fit/yourSize';

/** True when there's at least one size to check pieces against. */
export function fitFilterActive(sizes: EverydaySizes): boolean {
  return hasEverydaySizes(sizes);
}

type Item = Pick<Product, 'title' | 'brand' | 'icon' | 'availability'> & Partial<Pick<Product, 'gender'>>;

/** "Your size" for a product, read on the men's scale when it's only sold as menswear. */
export function yourSizeFor(item: Item, sizes: EverydaySizes): YourSize | null {
  if (!hasEverydaySizes(sizes)) return null;
  const depts = departmentsOf({ title: item.title, brand: item.brand, gender: item.gender });
  return yourSize(item, sizes, { menswear: depts.length === 1 && depts[0] === 'men' });
}

export function fitsProfile(item: Item, sizes: EverydaySizes): boolean {
  return yourSizeFor(item, sizes)?.level !== 'no';
}
