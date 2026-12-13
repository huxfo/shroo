/**
 * "Your size" — the gauge beside each piece, and the rule the shop pages use
 * to drop pieces you can't buy in your size.
 *
 * What it measures, and nothing more: the shop's own live size list and its
 * stock per size, compared with the everyday sizes you gave on the fit page
 * (a letter size, a UK number size, a jeans waist and leg, a UK shoe size).
 * Shroo has no sales or returns data, so this is never a prediction that a
 * piece will fit you. It answers "is your size listed, and in stock?":
 *
 *   - `yes`   your exact size is listed and in stock;
 *   - `close` your exact size isn't in stock, but a matching label (an M for
 *             a UK 10, say: shops convert differently) or the next size is;
 *   - `no`    your size, and the sizes either side, are sold out or not made.
 *
 * It only ever speaks once the shop has answered with its sizes and stock
 * (`availability.known`), and stays quiet on anything it can't read: a size
 * label it doesn't understand, an accessory, a piece with no sizes.
 */

import type { Availability } from '../catalog/availability';
import { garmentOf, normalizeLetter, parseSize, SIZE_STEP, type Garment, type ParsedSize, type Scale, type ShopContext } from './sizeLabels';

/** The sizes someone wears, as typed or tapped on the fit page. */
export type EverydaySizes = {
  /** XS, S, M, L, XL, XXL. */
  letter?: string;
  /** UK number size: 6, 8, 10… */
  uk?: string;
  /** Jeans waist, inches. */
  jeansWaist?: string;
  /** Jeans leg, inches. */
  jeansLeg?: string;
  /** UK shoe size: 7, 7.5… */
  shoe?: string;
};

export type YourSizeLevel = 'yes' | 'close' | 'no';

export type YourSize = {
  level: YourSizeLevel;
  /** The shop's label this is about (the one in stock, or the one that's sold out). */
  size?: string;
  /** One plain sentence on what was checked. */
  why: string;
};

/** Words for the gauge, kept here so every place says the same thing. */
export const YOUR_SIZE_LABEL: Record<YourSizeLevel, string> = {
  yes: 'your size',
  close: 'near your size',
  no: 'not in your size',
};

/** How full the gauge is for each answer. */
export const YOUR_SIZE_FILL: Record<YourSizeLevel, number> = { yes: 1, close: 0.5, no: 0 };

export const HONEST_NOTE = 'from the shop’s own size list and stock, not a promise it fits.';

const num = (v?: string) => {
  const n = Number(String(v ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function hasEverydaySizes(s: EverydaySizes): boolean {
  return !!(normalizeLetter(s.letter ?? '') || num(s.uk) || num(s.jeansWaist) || num(s.shoe));
}

type Grade = 'exact' | 'match' | 'near';
const RANK: Record<Grade, number> = { exact: 3, match: 2, near: 1 };

type Reading = { parsed: ParsedSize; kind: 'letter' | 'number'; leg?: number };

/**
 * A shop label read every way it can be: "UK 10 | EU 36 | US 06",
 * "M/12 - (UK 12/US 8/EU 40)", "UK 12 (M)", "W30 L32". Each part is read on its
 * own and tagged as a letter or number size.
 */
function readings(label: string, garment: Garment, scale: Scale, shop: ShopContext): Reading[] {
  const leg = /\bL\s?(\d{2})\b/i.exec(label)?.[1] ?? /^\s*W?\s?\d{2}\s*\/\s*(\d{2})\s*$/i.exec(label)?.[1];
  const parts = new Set<string>([label.trim()]);
  for (const p of label.split(/[|()]|\s[-–]\s/)) {
    const t = p.trim().replace(/^-+|-+$/g, '').trim();
    if (!t) continue;
    parts.add(t);
    // "M/12" mixes a letter and a number: read each side too.
    const halves = t.split('/').map((h) => h.trim());
    if (halves.length === 2 && halves.some((h) => normalizeLetter(h)) && halves.some((h) => /^\D*\d/.test(h))) halves.forEach((h) => parts.add(h));
  }
  const out: Reading[] = [];
  // A bare 23–44 on jeans or trousers is most often a waist, whatever else it could be.
  const bareWaist = /^\s*(\d{2})\s*$/.exec(label);
  if (garment === 'bottom' && bareWaist && Number(bareWaist[1]) >= 23 && Number(bareWaist[1]) <= 44) {
    out.push({ parsed: { kind: 'waist', waistCm: Math.round(Number(bareWaist[1]) * 2.54) }, kind: 'number' });
  }
  for (const p of parts) {
    const parsed = parseSize(p, garment, scale, shop);
    if (!parsed || parsed.kind === 'none') continue;
    if (out.length && bareWaist && parsed.kind !== 'waist') continue;
    const bare = p.replace(/^(UK|US|EU|AU|FR|IT)\s*/i, '');
    out.push({ parsed, kind: /[a-z]/i.test(bare) && !/^W\s?\d/i.test(bare) ? 'letter' : 'number', leg: leg ? Number(leg) : undefined });
  }
  return out;
}

/** How one shop label compares with your sizes, best reading wins. */
function gradeLabel(label: string, garment: Garment, scale: Scale, shop: ShopContext, sizes: EverydaySizes): { grade?: Grade; read: boolean } {
  const letter = normalizeLetter(sizes.letter ?? '');
  const letterAt = letter ? parseSize(letter, 'top', scale) : undefined;
  const li = letterAt?.kind === 'apparel' ? letterAt.lo : undefined;
  // UK number sizes are women's sizes; men's numbered tops are chest inches.
  const uk = scale === 'women' ? num(sizes.uk) : undefined;
  const waist = num(sizes.jeansWaist);
  const leg = num(sizes.jeansLeg);
  const shoe = num(sizes.shoe);

  // Only readings that can be held against a size you gave count: a waist
  // label says nothing to someone who only gave a letter size.
  const rs = readings(label, garment, scale, shop).filter(
    (r) => (r.parsed.kind === 'shoe' && shoe) || (r.parsed.kind === 'waist' && waist) || (r.parsed.kind === 'apparel' && (li !== undefined || uk)),
  );
  if (!rs.length) return { read: false };
  let best: Grade | undefined;
  const take = (g: Grade) => {
    if (!best || RANK[g] > RANK[best]) best = g;
  };

  const shoeFoot = (() => {
    if (!shoe) return undefined;
    const p = parseSize(`UK ${shoe}`, 'shoe', scale);
    return p?.kind === 'shoe' ? p.footCm : undefined;
  })();

  for (const r of rs) {
    const p = r.parsed;
    if (p.kind === 'shoe' && shoeFoot) {
      const d = Math.abs(p.footCm - shoeFoot);
      if (d <= 0.2) take('exact');
      else if (d <= 0.45) take('near');
    } else if (p.kind === 'waist' && waist) {
      const w = Math.round(p.waistCm / 2.54);
      const legOk = !leg || r.leg === undefined || r.leg === leg;
      if (w === waist && legOk) take('exact');
      // Right waist but another leg, or an inch either side: close.
      else if (Math.abs(w - waist) <= 1) take('near');
    } else if (p.kind === 'apparel') {
      const step = SIZE_STEP[scale];
      const own = r.kind === 'letter' ? li : uk;
      const other = r.kind === 'letter' ? uk : li;
      const inside = (i?: number) => i !== undefined && i >= p.lo && i <= p.hi;
      const nextTo = (i?: number) => i !== undefined && i >= p.lo - step && i <= p.hi + step;
      if (inside(own)) take('exact');
      else if (inside(other)) take('match');
      else if (nextTo(own) || nextTo(other)) take('near');
    }
  }
  return { grade: best, read: true };
}

/**
 * The answer for one piece. `null` = nothing honest to say: no sizes given
 * for this kind of piece, the shop hasn't answered yet, or its labels can't
 * be read.
 */
export function yourSize(
  item: { title: string; icon?: string; availability: Availability; currency?: string },
  sizes: EverydaySizes,
  opts: { menswear?: boolean } = {},
): YourSize | null {
  const a = item.availability;
  if (!a.known || !a.sizesAll.length) return null;
  const garment = garmentOf(item.title, { isShoe: item.icon === 'footsteps-outline' });
  if (garment === 'other') return null;

  const letter = normalizeLetter(sizes.letter ?? '');
  const scale: Scale = opts.menswear ? 'men' : 'women';
  const hasForGarment =
    garment === 'shoe' ? !!num(sizes.shoe)
    : garment === 'bottom' ? !!(num(sizes.jeansWaist) || letter || (scale === 'women' && num(sizes.uk)))
    : !!(letter || (scale === 'women' && num(sizes.uk)));
  if (!hasForGarment) return null;

  const shop: ShopContext = { currency: item.currency ?? 'GBP' };
  const inStock = new Set(a.sizesInStock.map((s) => s.toUpperCase()));
  let read = 0;
  const graded: { label: string; grade: Grade; stocked: boolean }[] = [];
  for (const label of a.sizesAll) {
    const g = gradeLabel(label, garment, scale, shop, sizes);
    if (g.read) read += 1;
    if (g.grade) graded.push({ label, grade: g.grade, stocked: inStock.has(label.toUpperCase()) });
  }
  // Most of the run has to be readable before "not made in your size" can be said.
  if (!graded.length && read < Math.ceil(a.sizesAll.length / 2)) return null;

  const pick = (stocked: boolean, grades: Grade[]) =>
    graded.filter((g) => g.stocked === stocked && grades.includes(g.grade)).sort((x, y) => RANK[y.grade] - RANK[x.grade])[0];

  const exact = pick(true, ['exact']);
  if (exact) return { level: 'yes', size: exact.label, why: `${exact.label} is listed and in stock.` };

  const near = pick(true, ['match', 'near']);
  if (near) {
    const soldOut = pick(false, ['exact']);
    const why =
      near.grade === 'match'
        ? `${near.label} is in stock. it’s the same size as yours on most charts, but this shop labels it differently.`
        : soldOut
          ? `${soldOut.label} is sold out. ${near.label}, one size away, is in stock.`
          : `your exact size isn’t listed. ${near.label}, one size away, is in stock.`;
    return { level: 'close', size: near.label, why };
  }

  const gone = pick(false, ['exact', 'match', 'near']);
  if (gone) return { level: 'no', size: gone.label, why: `${gone.label} is sold out${gone.grade === 'exact' ? '' : ', and nothing nearer your size is in'}.` };
  return { level: 'no', why: 'the shop doesn’t list your size for this piece.' };
}
