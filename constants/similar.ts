/**
 * "You may also like" — other pieces like the one being viewed.
 *
 * The garment word in the title ("shorts", "midi dress", "blazer") decides
 * what counts as similar; candidates come from the catalogue search for it,
 * then rank by how many other title words they share (fabric, cut, detail —
 * "towelling", "stripe", "high-waisted") and a matching colour. At most two
 * from any one shop, so it reads as a spread across shops rather than more
 * of the same store.
 */

import { browseProducts, categoryFor, searchProducts, type Product } from './catalog';

/** Garment words, most specific first — the first one found in a title wins. */
const GARMENTS = [
  'jumpsuit', 'playsuit', 'bodysuit', 'corset', 'bustier', 'dress', 'gown',
  'skort', 'skirt', 'shorts', 'jeans', 'cargo', 'trousers', 'pants', 'leggings', 'joggers',
  'blazer', 'jacket', 'coat', 'gilet', 'cardigan', 'jumper', 'sweater', 'hoodie', 'sweatshirt',
  'shirt', 'blouse', 'cami', 'tank', 'vest', 'tee', 't-shirt', 'top',
  'boots', 'heels', 'sandals', 'trainers', 'sneakers', 'loafers', 'flats', 'mules',
  'bikini', 'swimsuit', 'bag',
];

const STOP = new Set(['the', 'a', 'an', 'in', 'with', 'and', 'of', 'for', 'to', 'by', '-', '|', '&']);

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));

/** The garment word in a title ("Sunstripe Towelling Shorts" → "shorts"), if any. */
export function garmentWord(title: string): string | undefined {
  const t = ` ${title.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')} `;
  return GARMENTS.find((g) => new RegExp(`\\s${g}s?\\s`).test(t));
}

const MAX_PER_SHOP = 2;

/** Up to `limit` pieces similar to `item`, never the item itself. */
export function similarProducts(item: Product, limit = 12): Product[] {
  const garment = garmentWord(item.title);
  const pool = garment
    ? searchProducts(garment, { limit: 160 })
    : browseProducts({ limit: 400 }).filter((p) => categoryFor(undefined, p.title) === categoryFor(undefined, item.title));

  const mine = new Set(words(item.title));
  const colour = item.color?.toLowerCase();
  const scored = pool
    .filter((p) => p.id !== item.id && p.title.toLowerCase() !== item.title.toLowerCase())
    .filter((p) => !item.gender || !p.gender || item.gender === 'unisex' || p.gender === 'unisex' || p.gender === item.gender)
    .map((p) => {
      let score = 0;
      for (const w of words(p.title)) if (mine.has(w)) score += 1;
      if (colour && p.color?.toLowerCase() === colour) score += 1.5;
      if (p.brand !== item.brand) score += 0.5;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score);

  const perShop = new Map<string, number>();
  const out: Product[] = [];
  // Two colours of one piece share a name; show it once.
  const names = new Set<string>();
  for (const { p } of scored) {
    const n = perShop.get(p.brand) ?? 0;
    const name = `${p.brand}|${p.title}`.toLowerCase();
    if (n >= MAX_PER_SHOP || names.has(name)) continue;
    names.add(name);
    perShop.set(p.brand, n + 1);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
