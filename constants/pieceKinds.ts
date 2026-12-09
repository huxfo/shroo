import { categoryFor } from '@/constants/catalog/categories';

/**
 * The few plain groups a wardrobe's pieces are shown under, head to toe.
 * Deliberately broad: a handful of headings, not a shop's full category list.
 */
export type PieceKind = 'coats' | 'tops' | 'bottoms' | 'shoes' | 'extras';

export const PIECE_KINDS: { key: PieceKind; label: string }[] = [
  { key: 'coats', label: 'coats & jackets' },
  { key: 'tops', label: 'tops & dresses' },
  { key: 'bottoms', label: 'trousers & skirts' },
  { key: 'shoes', label: 'shoes' },
  { key: 'extras', label: 'bags & extras' },
];

const ONE_PIECE = /dress|jumpsuit|playsuit|romper/i;
const NOT_A_DRESS = /dress\s+(shirt|shoe|trouser|pant)/i;

/** Tops the shop filters don't have a word for — only asked once nothing else has claimed the piece. */
const MORE_TOPS = /\b(crew|polo|henley|tunic|jersey|vest|bralette|bustier|corset|cami|camisole|bodysuit|blouse|halter|tank|v-?neck|long sleeve|short sleeve)\b/i;

/**
 * Which group a piece goes under — read from its name, the same way the
 * shop's own filters sort pieces (`constants/catalog/categories.ts`).
 * Anything it can't place goes with the extras rather than under the wrong heading.
 */
export function kindOf(title: string): PieceKind {
  const kind = categoryFor(undefined, title);
  if (kind === 'jacket') return 'coats';
  if (kind === 'top' || kind === 'knit') return 'tops';
  if (kind === 'jeans') return 'bottoms';
  if (kind === 'skirt') return ONE_PIECE.test(title) && !NOT_A_DRESS.test(title) ? 'tops' : 'bottoms';
  if (kind === 'shoes') return 'shoes';
  if (kind === 'piece' && MORE_TOPS.test(title)) return 'tops';
  return 'extras';
}
