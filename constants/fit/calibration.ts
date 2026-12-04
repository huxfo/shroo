/**
 * How each shop's sizes run — the reason someone can be a small in one shop
 * and a medium in another. Two kinds of evidence, both from the shops
 * themselves, gathered by `scripts/calibrateShopSizing.ts` into
 * `shopCalibration.json`:
 *
 * 1. The shop's own size guide (`sizeChart.ts`) — the body each label is cut
 *    for. The strongest evidence: fit is worked out directly against it.
 *
 * 2. Model statements in product descriptions ("Model wears XS and is 5'7"),
 *    for shops with no readable guide. Fashion models are close to one
 *    reference body across brands, so the label a shop puts on its models says
 *    how it cuts relative to the others: per shop, the median worn size
 *    (corrected for the model's own measurements when stated) minus the median
 *    across all shops, in size steps, shrunk towards 0 when evidence is thin.
 *    Kept separately for letter and number sizes — a shop can skew them
 *    differently (Motel Rocks' XS is a UK 8). Weaker than a guide: models wear
 *    the shop's sample size, and sample-size habits vary by region too, so the
 *    "why" line always says this is inferred.
 */

import { fitCues, type ModelStatement } from './descriptionCues';
import { garmentOf, indexFromBody, normalizeLetter, parseSize, SIZE_STEP, type Scale, type ShopContext } from './sizeLabels';
import type { SizeChart } from './sizeChart';
import data from './shopCalibration.json';

export type LabelKind = 'letter' | 'number';

export type ModelOffset = {
  /** Size steps to move from the standard chart: + = this shop runs small (size up). */
  offset: number;
  samples: number;
  /** The label this shop's models most often wear. */
  typicalLabel?: string;
};

export type ShopCalibration = {
  scale: Scale;
  chart?: SizeChart;
  chartUrl?: string;
  models?: Partial<Record<LabelKind, ModelOffset>>;
};

export const labelKind = (label: string): LabelKind => (normalizeLetter(label.replace(/\s*\+$/, '')) ? 'letter' : 'number');

/** A model's body, when stated, as an index on the scale — undefined if not stated. */
function modelBodyIndex(s: ModelStatement, scale: Scale): number | undefined {
  const parts = [
    s.bustCm ? indexFromBody('bust', s.bustCm, scale) : undefined,
    s.waistCm ? indexFromBody('waist', s.waistCm, scale) : undefined,
    s.hipsCm ? indexFromBody('hips', s.hipsCm, scale) : undefined,
  ].filter((n): n is number => n !== undefined);
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : undefined;
}

/** A typical fashion model's body on each scale — stated measurements are corrected to it. */
export const REFERENCE_MODEL_INDEX: Record<Scale, number> = { women: 7, men: 1.5 };

/**
 * One statement's worn label as an index, normalised to the reference model
 * body when the model's measurements are given. Undefined when the label
 * can't be read for this garment.
 */
export function statementIndex(s: ModelStatement, title: string, scale: Scale, shop: ShopContext): number | undefined {
  const garment = garmentOf(title);
  if (garment === 'shoe' || garment === 'other') return undefined;
  const parsed = parseSize(s.label, garment === 'bottom' ? 'top' : garment, scale, shop);
  if (parsed?.kind !== 'apparel') return undefined;
  const worn = (parsed.lo + parsed.hi) / 2;
  const body = modelBodyIndex(s, scale);
  return body === undefined ? worn : worn - (body - REFERENCE_MODEL_INDEX[scale]);
}

export const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Below this many statements an offset is pulled hard towards 0. */
const SHRINK = 6;

export type Statements = Record<LabelKind, { indices: number[]; labels: string[] }>;

/**
 * Model offsets for every shop, comparing shops on the same scale and label
 * kind with each other.
 */
export function aggregateModels(perShop: Record<string, { scale: Scale; statements: Statements }>): Record<string, Partial<Record<LabelKind, ModelOffset>>> {
  const out: Record<string, Partial<Record<LabelKind, ModelOffset>>> = {};
  for (const scale of ['women', 'men'] as Scale[]) {
    for (const kind of ['letter', 'number'] as LabelKind[]) {
      const shops = Object.entries(perShop).filter(([, v]) => v.scale === scale && v.statements[kind].indices.length > 0);
      const medians = shops.filter(([, v]) => v.statements[kind].indices.length >= 5).map(([, v]) => median(v.statements[kind].indices));
      if (!medians.length) continue;
      const reference = median(medians);
      for (const [brand, v] of shops) {
        const { indices, labels } = v.statements[kind];
        const n = indices.length;
        const raw = (median(indices) - reference) / SIZE_STEP[scale];
        const counts = new Map<string, number>();
        for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
        (out[brand] ??= {})[kind] = {
          offset: Math.round(raw * (n / (n + SHRINK)) * 100) / 100,
          samples: n,
          typicalLabel: [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
        };
      }
    }
  }
  return out;
}

/** Collect one shop's model statements from its products' descriptions (used by the script). */
export function collectStatements(products: { title: string; description?: string }[], scale: Scale, shop: ShopContext): Statements {
  const out: Statements = { letter: { indices: [], labels: [] }, number: { indices: [], labels: [] } };
  for (const p of products) {
    for (const s of fitCues(p.description, p.title).models) {
      const i = statementIndex(s, p.title, scale, shop);
      if (i === undefined) continue;
      const kind = labelKind(s.label);
      out[kind].indices.push(i);
      out[kind].labels.push(s.label.toUpperCase());
    }
  }
  return out;
}

/** Shops that only sell menswear — their sizes are read on the men's scale. */
export const MENSWEAR_SHOPS = new Set(['Taylor Stitch', 'True Classic', 'Mack Weldon', 'Percival']);

/**
 * Editorial notes for shops with no guide and too few model statements — how a
 * label's sizing is commonly reported. A weak fallback, always said so.
 */
const REPORTED: Record<string, { lean: number; note: string }> = {
  'Oh Polly': { lean: 0.5, note: 'bodycon styles are often reported to run small' },
  'H&M': { lean: 0.5, note: 'often reported to run small' },
};

type Generated = { generatedAt: string; shops: Record<string, ShopCalibration> };
const GENERATED = data as unknown as Generated;

/** Minimum model statements before a model-based offset is used at all. */
export const MIN_MODEL_SAMPLES = 8;

/** Everything known about how a shop's sizes run. */
export function shopCalibration(brand: string): ShopCalibration | undefined {
  return GENERATED.shops[brand];
}

export function reportedLean(brand: string): { lean: number; note: string } | undefined {
  return REPORTED[brand];
}
