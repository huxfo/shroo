/**
 * Data-quality status: `estimated` (see `constants/dataQuality.ts`, fields
 * `sizeGuidance` and `fitMatch`). Never presented as authoritative.
 *
 * Two independent, clearly separated inputs feed a suggestion:
 *   - measurements the user gave (cm), placed on a *rough unisex* body chart;
 *   - the "usual size" the user told us they wear.
 * A measurements-based suggestion is never presented as certain — there is no
 * retailer size chart in the data to check it against. A usual-size suggestion is
 * lower confidence still. Brand fit tendencies (`RETAILER_SIZING`) and a
 * product's fit-review lean are folded in as caveats, not certainties.
 */

// -------------------------------------------------------------------------
//  Measurements — only what actually drives a recommendation is collected.
// -------------------------------------------------------------------------

export type Measurements = {
  /** chest / bust, cm — for tops, knitwear, jackets, dresses */
  chestCm?: number;
  /** waist, cm — for jeans, trousers, skirts, shorts */
  waistCm?: number;
  /** foot length heel-to-toe, cm — for shoes */
  footCm?: number;
};

export const MEASUREMENT_KEYS = ['chestCm', 'waistCm', 'footCm'] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];

export const MEASUREMENT_RANGES: Record<
  MeasurementKey,
  { min: number; max: number; label: string; example: number; help: string }
> = {
  chestCm: { min: 68, max: 150, label: 'chest / bust', example: 96, help: 'around the fullest part' },
  waistCm: { min: 55, max: 150, label: 'waist', example: 78, help: 'narrowest part, above the hip' },
  footCm: { min: 19, max: 34, label: 'foot length', example: 25, help: 'heel to longest toe' },
};

export type MeasurementCheck =
  | { ok: true; cm: number }
  | { ok: false; kind: 'empty' }
  | { ok: false; kind: 'not-a-number'; message: string }
  | { ok: false; kind: 'unit'; message: string; cm: number }
  | { ok: false; kind: 'range'; message: string };

/** Validate a raw text field: is it a number, in cm, and in a plausible range? */
export function checkMeasurement(key: MeasurementKey, raw: string): MeasurementCheck {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return { ok: false, kind: 'empty' };

  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, kind: 'not-a-number', message: 'enter a number in centimetres' };

  const { min, max } = MEASUREMENT_RANGES[key];
  if (n < min) {
    const asCm = Math.round(n * 2.54);
    if (asCm >= min && asCm <= max) {
      return { ok: false, kind: 'unit', message: `that looks like inches — in cm it’s about ${asCm}`, cm: asCm };
    }
    return { ok: false, kind: 'range', message: `that’s below ${min} cm — measure in centimetres` };
  }
  if (n > max) return { ok: false, kind: 'range', message: `that’s above ${max} cm — check the tape is in cm` };

  return { ok: true, cm: Math.round(n * 10) / 10 };
}

// -------------------------------------------------------------------------
//  Rough unisex body chart (cm). NOT a retailer chart.
// -------------------------------------------------------------------------

type Bucket = { size: string; lo: number; hi: number };

const CHEST: Bucket[] = [
  { size: 'XS', lo: 76, hi: 86 },
  { size: 'S', lo: 86, hi: 94 },
  { size: 'M', lo: 94, hi: 102 },
  { size: 'L', lo: 102, hi: 112 },
  { size: 'XL', lo: 112, hi: 124 },
  { size: 'XXL', lo: 124, hi: 138 },
];

const WAIST_LETTER: Bucket[] = [
  { size: 'XS', lo: 58, hi: 66 },
  { size: 'S', lo: 66, hi: 74 },
  { size: 'M', lo: 74, hi: 84 },
  { size: 'L', lo: 84, hi: 94 },
  { size: 'XL', lo: 94, hi: 106 },
  { size: 'XXL', lo: 106, hi: 120 },
];

const WAIST_NUMERIC: Bucket[] = [
  { size: '24', lo: 60, hi: 63 },
  { size: '25', lo: 63, hi: 66 },
  { size: '26', lo: 66, hi: 69 },
  { size: '27', lo: 69, hi: 72 },
  { size: '28', lo: 72, hi: 76 },
  { size: '29', lo: 76, hi: 80 },
  { size: '30', lo: 80, hi: 84 },
  { size: '31', lo: 84, hi: 88 },
  { size: '32', lo: 88, hi: 93 },
  { size: '33', lo: 93, hi: 98 },
  { size: '34', lo: 98, hi: 104 },
];

const FOOT: Bucket[] = [
  { size: '35', lo: 21.8, hi: 22.5 },
  { size: '36', lo: 22.5, hi: 23.1 },
  { size: '37', lo: 23.1, hi: 23.8 },
  { size: '38', lo: 23.8, hi: 24.4 },
  { size: '39', lo: 24.4, hi: 25.1 },
  { size: '40', lo: 25.1, hi: 25.7 },
  { size: '41', lo: 25.7, hi: 26.4 },
  { size: '42', lo: 26.4, hi: 27.1 },
  { size: '43', lo: 27.1, hi: 27.8 },
  { size: '44', lo: 27.8, hi: 28.5 },
  { size: '45', lo: 28.5, hi: 29.2 },
];

// -------------------------------------------------------------------------
//  Brand fit tendencies — widely-reported leanings, not per-product truth.
// -------------------------------------------------------------------------

export type FitLean = 'small' | 'large' | 'true';
export type RetailerSizing = { note: string; lean: FitLean };

export const RETAILER_SIZING: Record<string, RetailerSizing> = {
  'Princess Polly': { note: 'shoppers mostly report true to size', lean: 'true' },
  Edikted: { note: 'often reported small, especially fitted styles', lean: 'small' },
  'White Fox': { note: 'roughly true to size; bodycon styles fit tight', lean: 'true' },
  'Motel Rocks': { note: 'widely reported to run small — many size up', lean: 'small' },
  'Oh Polly': { note: 'bodycon and corset styles run very small', lean: 'small' },
  'H&M': { note: 'womenswear tends to run small and varies by line', lean: 'small' },
};

export function retailerSizing(brand: string | undefined): RetailerSizing | undefined {
  return brand ? RETAILER_SIZING[brand] : undefined;
}

// -------------------------------------------------------------------------
//  Placing a measurement on a chart
// -------------------------------------------------------------------------

type Garment = 'top' | 'bottom' | 'shoe' | 'other';

function garmentOf(title: string, isShoe?: boolean): Garment {
  if (isShoe) return 'shoe';
  const t = title.toLowerCase();
  if (/\b(bag|tote|clutch|purse|backpack|belt|scarf|hat|beanie|cap|sunglass(es)?|jewel|necklace|earring|bracelet|ring|choker|hair)\b/.test(t)) {
    return 'other';
  }
  if (/jean|trouser|pant|skirt|short|cargo|denim|chino|legging/.test(t)) return 'bottom';
  return 'top';
}

const mid = (b: Bucket) => (b.lo + b.hi) / 2;
const inStockCI = (stock: string[], size: string) => stock.some((x) => x.toUpperCase() === size.toUpperCase());

type Placed = {
  size: string;
  ideal: string;
  cm: number;
  dimension: string;
  between: boolean;
  snapped: boolean;
  edge?: 'up' | 'down';
  neighbour?: string;
  position: string;
};

function place(chart: Bucket[], cm: number, stock: string[], dimension: string): Placed | null {
  let idx = chart.findIndex((b) => cm >= b.lo && cm < b.hi);
  let between = false;
  if (idx < 0) {
    if (cm < chart[0].lo) idx = 0;
    else if (cm >= chart[chart.length - 1].hi) idx = chart.length - 1;
    else {
      idx = chart.reduce((best, b, i) => (Math.abs(mid(b) - cm) < Math.abs(mid(chart[best]) - cm) ? i : best), 0);
      between = true;
    }
  }
  const ideal = chart[idx].size;

  let placedIdx = idx;
  if (!inStockCI(stock, ideal)) {
    let up = -1;
    let down = -1;
    for (let i = idx + 1; i < chart.length; i++) if (inStockCI(stock, chart[i].size)) { up = i; break; }
    for (let i = idx - 1; i >= 0; i--) if (inStockCI(stock, chart[i].size)) { down = i; break; }
    if (up >= 0) placedIdx = up;
    else if (down >= 0) placedIdx = down;
    else return null;
  }

  const b = chart[idx];
  const frac = (cm - b.lo) / (b.hi - b.lo);
  let position = 'in the middle of';
  let edge: Placed['edge'];
  let neighbour: string | undefined;
  if (between) {
    position = 'between sizes, nearest';
  } else if (frac <= 0.22 && idx > 0) {
    position = 'toward the low end of';
    edge = 'down';
    neighbour = `${chart[idx - 1].size}/${ideal}`;
  } else if (frac >= 0.78 && idx < chart.length - 1) {
    position = 'toward the high end of';
    edge = 'up';
    neighbour = `${ideal}/${chart[idx + 1].size}`;
  }

  return {
    size: chart[placedIdx].size,
    ideal,
    cm,
    dimension,
    between,
    snapped: placedIdx !== idx,
    edge,
    neighbour,
    position,
  };
}

// -------------------------------------------------------------------------
//  The suggestion
// -------------------------------------------------------------------------

export type SizeBasis = 'measurements' | 'usual-size';
export type SizeConfidence = 'low' | 'medium';

export type SizeGuidance = {
  size: string;
  basis: SizeBasis;
  /** never 'high' — there is no retailer chart to be certain against. */
  confidence: SizeConfidence;
  /** short text for the pill: "fair estimate" | "rough estimate" | "your usual size". */
  confidenceLabel: string;
  /** "from your measurements" | "your usual size". */
  basisLabel: string;
  /** one sentence: what the suggestion is based on. */
  reason: string;
  /** always at least one — the things we can't be sure about. */
  caveats: string[];
  /** direction the item is reported to run, if any signal says so. */
  runs?: FitLean;
};

type FitInputs = { measurements?: Measurements; usualTop?: string; usualBottom?: string };
type FitSignals = { brand?: string };

/**
 * A size suggestion from the user's own measurements.
 *
 * `sizeRun` is the retailer's published size run — the set of labels this
 * garment actually comes in — not a stock list. Fit and availability are
 * separate questions: the suggestion answers "which size is likely to fit you",
 * and the screen says separately whether that size can be bought. (It used to
 * take `sizesInStock`, which came from data that marked everything available
 * whenever stock was unknown.)
 *
 * The brand lean folded in as a caveat is editorial — a human-written note about
 * how a label's sizing is commonly reported, in `RETAILER_SIZING` — and is
 * presented as a caveat, never as the brand's own chart.
 */
export function sizeGuidance(
  opts: { title: string; isShoe?: boolean; sizeRun: string[] },
  inputs: FitInputs,
  signals: FitSignals = {},
): SizeGuidance | null {
  const garment = garmentOf(opts.title, opts.isShoe);
  if (garment === 'other') return null;

  const stock = opts.sizeRun ?? [];
  if (!stock.length) return null;

  const brandNote = retailerSizing(signals.brand);
  const runs: FitLean | undefined = brandNote?.lean;
  const brandCaveat = brandNote
    ? `${signals.brand}: ${brandNote.note}`
    : `no ${signals.brand ?? 'shop'} size chart in the data — this is a general estimate`;
  const runsCaveat =
    runs === 'small' ? 'shoppers say it runs small — the next size up may be safer'
    : runs === 'large' ? 'shoppers say it runs big — the next size down may be closer'
    : null;

  // --- measurements path -------------------------------------------------
  const m = inputs.measurements;
  let placed: Placed | null = null;
  if (m) {
    if (garment === 'shoe' && m.footCm) {
      placed = place(FOOT, m.footCm, stock, 'foot length');
    } else if (garment === 'bottom' && m.waistCm) {
      const numeric = stock.some((s) => /^\d{2}$/.test(s));
      placed = place(numeric ? WAIST_NUMERIC : WAIST_LETTER, m.waistCm, stock, 'waist');
    } else if (garment === 'top' && m.chestCm) {
      placed = place(CHEST, m.chestCm, stock, 'chest');
    }
  }

  if (placed) {
    const caveats = [brandCaveat];
    if (placed.between) caveats.push(`your ${placed.dimension} sits between sizes — ${placed.size} is the nearest`);
    else if (placed.edge) {
      caveats.push(
        `you’re near the ${placed.neighbour} line — ${placed.edge === 'up' ? 'size up for a looser fit' : 'size down for a fitted look'}`,
      );
    }
    if (placed.snapped) caveats.push(`${placed.ideal} would be closest but isn’t in stock — ${placed.size} is nearest`);
    const isOnePiece = /dress|gown|jumpsuit|playsuit|romper/.test(opts.title.toLowerCase());
    if (garment === 'top' && isOnePiece) caveats.push('a one-piece also fits at the hip and length — chest alone is a rough guide');
    if (runsCaveat) caveats.push(runsCaveat);

    const shaky = placed.between || placed.snapped || (garment === 'top' && isOnePiece);
    const confidence: SizeConfidence = shaky ? 'low' : 'medium';

    return {
      size: placed.size,
      basis: 'measurements',
      confidence,
      confidenceLabel: confidence === 'medium' ? 'fair estimate' : 'rough estimate',
      basisLabel: 'from your measurements',
      reason: placed.between
        ? `your ${placed.dimension} (${Math.round(placed.cm)} cm) is between sizes, nearest ${placed.ideal}`
        : `your ${placed.dimension} (${Math.round(placed.cm)} cm) sits ${placed.position} ${placed.ideal} on a general chart`,
      caveats,
      runs,
    };
  }

  // --- usual-size path -------------------------------------------------
  const usual = garment === 'bottom' ? inputs.usualBottom : garment === 'shoe' ? undefined : inputs.usualTop;
  const u = usual?.trim();
  if (u) {
    const norm = u.toUpperCase();
    const listed = inStockCI(stock, norm);
    const caveats = [
      'this is the size you told us you usually wear — not checked against your measurements or the shop’s chart',
    ];
    if (brandNote) caveats.push(`${signals.brand}: ${brandNote.note}`);
    if (!listed) caveats.push(`${u} isn’t listed as in stock here`);
    if (runsCaveat) caveats.push(runsCaveat.split(' — ')[0]);

    return {
      size: norm,
      basis: 'usual-size',
      confidence: 'low',
      confidenceLabel: 'your usual size',
      basisLabel: 'your usual size',
      reason: `you said you usually wear ${norm}${garment === 'bottom' ? ' on the bottom' : ''}`,
      caveats,
      runs,
    };
  }

  return null;
}
