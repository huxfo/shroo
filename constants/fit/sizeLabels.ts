/**
 * Every shop labels sizes its own way — letters (XS, S/M), UK/AU dress sizes
 * (8, AU 10), US sizes (US 4), EU sizes (38), jeans waists (W28 L32, or a
 * bare 28 on a pair of jeans), shoe sizes in four systems, and things with no
 * size at all (one size, rings, 100 mls). This file turns any of them into a
 * position on one common scale, so a body measurement can be compared with
 * any shop's labels — before the shop's own calibration
 * (`constants/fit/calibration.ts`) shifts that scale for how *that* shop cuts.
 *
 * Two apparel scales, because women's and men's sizing don't line up:
 *   - women: UK dress-size units (XS = 6, S = 8, M = 10…); one size step = 2
 *   - men:   letter steps (XS = 0, S = 1, M = 2…); one size step = 1
 * Body measurements map onto the same scales through a standard high-street
 * chart (`indexFromBody`). It's a reference point, not any one shop's chart —
 * the per-shop offset is what accounts for a shop cutting smaller or bigger.
 */

export type Scale = 'women' | 'men';
export type Garment = 'top' | 'onepiece' | 'bottom' | 'shoe' | 'other';
export type BodyDim = 'bust' | 'waist' | 'hips';

/** How big one "size" is on each scale — the unit shop offsets are given in. */
export const SIZE_STEP: Record<Scale, number> = { women: 2, men: 1 };

export type ParsedSize =
  /** A garment size: a point (S → 8..8) or a span (S/M → 8..10) on the scale. */
  | { kind: 'apparel'; scale: Scale; lo: number; hi: number }
  /** A jeans/trouser waist in cm (from W28, or a bare 28 on bottoms). */
  | { kind: 'waist'; waistCm: number }
  /** A shoe, as the foot length it's made for. */
  | { kind: 'shoe'; footCm: number }
  /** One size, a ring, a bottle — nothing to fit. */
  | { kind: 'none' };

/** What the shop is, as far as reading its bare numbers goes. */
export type ShopContext = { currency?: string };

// ---------------------------------------------------------------------------
//  Letters
// ---------------------------------------------------------------------------

const WOMEN_LETTER: Record<string, number> = { '4XS': 0, '3XS': 2, XXS: 4, XS: 6, S: 8, M: 10, L: 12, XL: 14, XXL: 16, '3XL': 18, '4XL': 20, '5XL': 22 };
const MEN_LETTER: Record<string, number> = { XXS: -1, XS: 0, S: 1, M: 2, L: 3, XL: 4, XXL: 5, '3XL': 6, '4XL': 7, '5XL': 8 };

const WORDS: [RegExp, string][] = [
  [/^(xxx|3x|triple x)[- ]?small$/, '3XS'],
  [/^(xx|2x|double x)[- ]?small$/, 'XXS'],
  [/^(x|extra)[- ]?small$/, 'XS'],
  [/^small$/, 'S'],
  [/^medium$/, 'M'],
  [/^large$/, 'L'],
  [/^(x|extra)[- ]?large$/, 'XL'],
  [/^(xx|2x|double x)[- ]?large$/, 'XXL'],
  [/^(xxx|3x)[- ]?large$/, '3XL'],
];

/** "extra small" → "XS", "2XL" → "XXL", "s" → "S". Undefined if it isn't a letter size. */
export function normalizeLetter(raw: string): string | undefined {
  const t = raw.trim().toLowerCase().replace(/\.$/, '');
  for (const [rx, out] of WORDS) if (rx.test(t)) return out;
  const u = t.toUpperCase().replace(/^2XS$/, 'XXS').replace(/^2XL$/, 'XXL').replace(/^XXXS$/, '3XS').replace(/^XXXL$/, '3XL');
  return u in WOMEN_LETTER || u in MEN_LETTER ? u : undefined;
}

function letterIndex(letter: string, scale: Scale): number | undefined {
  return (scale === 'women' ? WOMEN_LETTER : MEN_LETTER)[letter];
}

// ---------------------------------------------------------------------------
//  Shoes — every system to foot length (cm), via EU (Paris points).
// ---------------------------------------------------------------------------

const footFromEU = (eu: number) => Math.round((eu / 1.5 - 1.5) * 10) / 10;

function shoeFoot(system: 'EU' | 'UK' | 'US' | 'AU', n: number, scale: Scale): number | undefined {
  let eu: number;
  if (system === 'EU') eu = n;
  else if (system === 'UK') eu = n + (scale === 'men' ? 33.5 : 33);
  else eu = n + (scale === 'men' ? 32.5 : 31); // US / AU women's run 2 above UK, men's 1
  if (eu < 30 || eu > 50) return undefined;
  return footFromEU(eu);
}

// ---------------------------------------------------------------------------
//  Parsing one label
// ---------------------------------------------------------------------------

const NO_SIZE = /^(one ?size|os|o\/s|osfa|free ?size|universal|ring size .*|\d+\s?mls?|\d+\s?ml|n\/a|default title)$/i;

/**
 * Read one size label in the context it appears in — the garment it's on and
 * the shop selling it. Returns undefined for anything it can't place honestly
 * (better no answer than a wrong one).
 */
export function parseSize(label: string, garment: Garment, scale: Scale, shop: ShopContext = {}): ParsedSize | undefined {
  const raw = label.trim();
  if (!raw) return undefined;
  if (NO_SIZE.test(raw)) return { kind: 'none' };

  // Shoes, explicitly labelled or on a shoe.
  const shoeLabel = /^shoe\s+/i.test(raw);
  if (garment === 'shoe' || shoeLabel) {
    const m = /^(?:shoe\s+)?(EU|UK|US|AU)?\s*(\d{1,2}(?:\.5)?)$/i.exec(raw);
    if (!m) return undefined;
    const n = Number(m[2]);
    const sys = (m[1]?.toUpperCase() as 'EU' | 'UK' | 'US' | 'AU' | undefined) ?? (n >= 30 ? 'EU' : shop.currency === 'GBP' ? 'UK' : 'US');
    const footCm = shoeFoot(sys, n, scale);
    return footCm ? { kind: 'shoe', footCm } : undefined;
  }

  // Jeans: W28, W28 L32, 28/32, 28R.
  const jeans = /^W\s?(\d{2})(?:\s*\/?\s*L\s?\d{2})?$|^(\d{2})\s?(?:\/\s?\d{2}|[RSL]|reg|short|long)$/i.exec(raw);
  if (jeans) return { kind: 'waist', waistCm: Math.round(Number(jeans[1] ?? jeans[2]) * 2.54) };

  // Letters (whole words first, so "x-small" isn't read as a span), including "S+" (petite/tall/plus variants keep their base size).
  const letter = normalizeLetter(raw.replace(/\s*(\+|petite|tall|plus|curve)$/i, ''));
  if (letter) {
    const i = letterIndex(letter, scale);
    return i === undefined ? undefined : { kind: 'apparel', scale, lo: i, hi: i };
  }

  // Spans: "S/M", "XS-S", "8/10", "M/L".
  const span = /^([^/\-–]+)\s*[/\-–]\s*([^/\-–]+)$/.exec(raw);
  if (span) {
    const a = parseSize(span[1], garment, scale, shop);
    const b = parseSize(span[2], garment, scale, shop);
    if (a?.kind === 'apparel' && b?.kind === 'apparel') return { kind: 'apparel', scale, lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi) };
    return undefined;
  }

  // Numbers, with or without a system prefix.
  const num = /^(UK|AU|US|EU|FR|IT)?\s*(\d{1,2}(?:\.5)?)$/i.exec(raw);
  if (!num) return undefined;
  const n = Number(num[2]);
  const sys = num[1]?.toUpperCase();

  // A bare 24–40 on jeans/trousers is a waist in inches.
  if (!sys && garment === 'bottom' && n >= 23 && n <= 44 && (scale === 'men' || n % 2 === 1 || n <= 30)) {
    return { kind: 'waist', waistCm: Math.round(n * 2.54) };
  }

  if (scale === 'men') {
    // Men's numeric tops are usually chest inches (38, 40, 42…).
    if (!sys && n >= 34 && n <= 52) return { kind: 'apparel', scale, ...point(indexFromBody('bust', n * 2.54, 'men')) };
    return undefined;
  }

  // Women's dress sizes onto UK units.
  let uk: number | undefined;
  if (sys === 'UK' || sys === 'AU') uk = n;
  else if (sys === 'US') uk = n + 4;
  else if (sys === 'EU' || sys === 'FR') uk = n - 28 - (sys === 'FR' ? 2 : 0);
  else if (sys === 'IT') uk = n - 32;
  else if (n >= 30 && n <= 54) uk = n - 28; // bare EU
  else if (n <= 26) uk = shop.currency === 'USD' ? n + 4 : n; // bare UK/AU, or US in a US shop
  if (uk === undefined || uk < 0 || uk > 34) return undefined;
  return { kind: 'apparel', scale, lo: uk, hi: uk };
}

const point = (i: number) => ({ lo: i, hi: i });

// ---------------------------------------------------------------------------
//  Bodies onto the scale
// ---------------------------------------------------------------------------

/**
 * A standard high-street body chart — the reference every shop is compared
 * against, and what's used for shops that publish no size guide of their own.
 * Women: UK 8 = bust 83 / waist 65 / hips 90, 5 cm a size (2.5 per UK unit)
 * up to UK 16 and 7 cm a size beyond — the grading real UK/AU size guides use
 * (Motel Rocks, Jigsaw, Disturbia all step ~5 cm). Men: S = chest 92 /
 * waist 78 / hips 95, about 5.5 cm a size.
 */
const WOMEN_BASE: Record<BodyDim, number> = { bust: 83, waist: 65, hips: 90 };
const MEN_BASE: Record<BodyDim, number> = { bust: 92, waist: 78, hips: 95 };

export function indexFromBody(dim: BodyDim, cm: number, scale: Scale): number {
  if (scale === 'women') {
    const linear = 8 + (cm - WOMEN_BASE[dim]) / 2.5;
    return linear <= 16 ? linear : 16 + (cm - (WOMEN_BASE[dim] + 20)) / 3.5;
  }
  return 1 + (cm - MEN_BASE[dim]) / 5.5;
}

/** The inverse: the body (cm) a standard size index is cut for. */
export function bodyFromIndex(dim: BodyDim, index: number, scale: Scale): number {
  if (scale === 'women') {
    return index <= 16 ? WOMEN_BASE[dim] + (index - 8) * 2.5 : WOMEN_BASE[dim] + 20 + (index - 16) * 3.5;
  }
  return MEN_BASE[dim] + (index - 1) * 5.5;
}

/** A size's label for a scale index, for messages ("about a UK 10" / "about an M"). */
export function describeIndex(i: number, scale: Scale): string {
  const table = scale === 'women' ? WOMEN_LETTER : MEN_LETTER;
  let best = 'M';
  let d = Infinity;
  for (const [k, v] of Object.entries(table)) {
    if (Math.abs(v - i) < d) {
      d = Math.abs(v - i);
      best = k;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
//  What kind of garment is this?
// ---------------------------------------------------------------------------

export function garmentOf(title: string, opts: { isShoe?: boolean; type?: string } = {}): Garment {
  if (opts.isShoe) return 'shoe';
  const t = `${opts.type ?? ''} ${title}`.toLowerCase();
  if (/\b(bag|tote|clutch|purse|backpack|wallet|belt|scarf|hat|beanie|cap|sunglass(es)?|jewel|necklace|earring|bracelet|ring|choker|hair|sock|perfume|fragrance|candle|keyring|sticker|pin|patch|poster|guitar pick)s?\b/.test(t)) {
    return 'other';
  }
  if (/\b(boot|shoe|sneaker|trainer|heel|sandal|loafer|flat|mule|slipper|pump)s?\b/.test(t)) return 'shoe';
  if (/\b(dress|gown|jumpsuit|playsuit|romper|catsuit|bodysuit|unitard)s?\b/.test(t)) return 'onepiece';
  if (/\b(jean|trouser|pant|skirt|skort|short|cargo|denim|chino|legging|jogger|sweatpant|culotte)s?\b/.test(t)) return 'bottom';
  return 'top';
}

/** The body measurements that decide a garment's fit, most important first. */
export const DIMS_FOR: Record<Garment, BodyDim[]> = {
  top: ['bust'],
  onepiece: ['bust', 'waist', 'hips'],
  bottom: ['waist', 'hips'],
  shoe: [],
  other: [],
};
