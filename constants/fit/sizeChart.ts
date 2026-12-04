/**
 * Reads a shop's own published size guide — the strongest evidence of how its
 * labels run, because it states the body each label is cut for. Motel Rocks'
 * XS is for a 85 cm bust; Edikted's S is for 82.5–86.4 cm. Same person,
 * different label: that's the discrepancy this exists to capture.
 *
 * Size guides are HTML tables in one of two layouts, both handled:
 *   - sizes as rows:    Size | UK | USA | EU | Bust | Waist | Hips
 *   - sizes as columns: ""   | XS | S | M …   then rows "Bust", "Waist", "Hip"
 * Measurements in cm or inches, single values or ranges ("31.5–32.5").
 * Anything that doesn't read cleanly (too few sizes, not increasing,
 * implausible numbers) is rejected rather than guessed at.
 */

import { normalizeLetter, type BodyDim } from './sizeLabels';

export type Range = [number, number];
export type ChartRow = { labels: string[]; bust?: Range; waist?: Range; hips?: Range };
export type SizeChart = { rows: ChartRow[] };

const decode = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#8221;|&rdquo;|&#8243;|&quot;/g, '"')
    .replace(/[”″“]/g, '"')
    .replace(/&ndash;|&#8211;|&mdash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();

/** Every table as a grid of cell text, with merged (colspan) cells repeated so columns line up. */
function tables(html: string): string[][][] {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((t) =>
    [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) =>
      [...r[0].matchAll(/<t[hd]([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].flatMap((c) => {
        const span = Number(/colspan\s*=\s*["']?(\d+)/i.exec(c[1])?.[1] ?? 1);
        return Array<string>(Math.min(Math.max(span, 1), 12)).fill(decode(c[2]));
      }),
    ),
  );
}

const DIM_WORD: [RegExp, BodyDim][] = [
  [/^(bust|chest)\b/i, 'bust'],
  [/^(natural )?waist\b(?!.*(jean|belt))/i, 'waist'],
  [/^hips?\b/i, 'hips'],
];
const dimOf = (header: string): BodyDim | undefined => DIM_WORD.find(([rx]) => rx.test(header.trim()))?.[1];

const SYSTEM_WORD = /^(uk|au|aus|us|usa|eu|eur|fr|it)\b/i;

/** "85cm" | "31.5–32.5" | "77 - 82" | '24"' → a range in cm. */
export function parseMeasure(cell: string, inchesHint = false): Range | undefined {
  const nums = [...cell.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  if (!nums.length || nums.length > 2) return undefined;
  const lo = nums[0];
  const hi = nums[1] ?? nums[0];
  const inches = /"|in\b|inch/i.test(cell) || (!/cm/i.test(cell) && (inchesHint || hi < 55));
  const k = inches ? 2.54 : 1;
  const r: Range = [Math.round(lo * k * 10) / 10, Math.round(hi * k * 10) / 10];
  return r[0] >= 50 && r[1] <= 170 && r[0] <= r[1] ? r : undefined;
}

function label(system: string | undefined, value: string): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  if (normalizeLetter(v)) return normalizeLetter(v);
  if (!/^\d{1,2}(\.5)?$/.test(v)) return undefined;
  const sys = system?.toUpperCase().replace('USA', 'US').replace('AUS', 'AU').replace('EUR', 'EU');
  return sys ? `${sys} ${v}` : v;
}

/** Sizes as rows: a header with size-system columns and body-measurement columns. */
function fromRowLayout(grid: string[][]): SizeChart | undefined {
  const hi = grid.findIndex((r) => r.some((c) => dimOf(c)));
  if (hi < 0) return undefined;
  const header = grid[hi];
  const inchesHint = header.some((h) => /\(in|inch/i.test(h));
  const rows: ChartRow[] = [];
  for (const r of grid.slice(hi + 1)) {
    const labels: string[] = [];
    const row: ChartRow = { labels };
    header.forEach((h, i) => {
      const cell = r[i] ?? '';
      const dim = dimOf(h);
      if (dim) {
        if (!row[dim]) row[dim] = parseMeasure(cell, inchesHint);
      } else {
        const l = label(SYSTEM_WORD.exec(h)?.[1], cell);
        if (l) labels.push(l);
      }
    });
    if (labels.length && (row.bust || row.waist || row.hips)) rows.push(row);
  }
  return valid(rows);
}

/**
 * Sizes as columns: label rows first, then one row per body measurement. A
 * label merged across several columns (Jigsaw's XS spans UK 6 and UK 8)
 * yields one row per column, each with its own measurements.
 */
function fromColumnLayout(grid: string[][]): SizeChart | undefined {
  const isLabelRow = (r: string[]) =>
    !dimOf(r[0] ?? '') && r.slice(1).some((c) => c.trim()) && r.slice(1).every((c) => !c.trim() || label(SYSTEM_WORD.exec(r[0] ?? '')?.[1], c));
  const labelRows = grid.filter(isLabelRow);
  const dimRows = grid.filter((r) => dimOf(r[0] ?? ''));
  if (!labelRows.length || !dimRows.length) return undefined;
  const width = Math.max(...grid.map((r) => r.length));
  const inchesHint = dimRows.some((r) => /\(in|inch/i.test(r[0]));
  const rows: ChartRow[] = [];
  for (let i = 1; i < width; i++) {
    const row: ChartRow = { labels: [] };
    for (const r of dimRows) {
      const dim = dimOf(r[0])!;
      if (!row[dim] && r[i]?.trim()) row[dim] = parseMeasure(r[i], inchesHint);
    }
    if (!row.bust && !row.waist && !row.hips) continue;
    for (const r of labelRows) {
      const l = r[i]?.trim() ? label(SYSTEM_WORD.exec(r[0] ?? '')?.[1], r[i]) : undefined;
      if (l && !row.labels.includes(l)) row.labels.push(l);
    }
    if (row.labels.length) rows.push(row);
  }
  return valid(rows);
}

/** At least three sizes, every measurement increasing with size, and a bust or waist to fit by. */
function valid(rows: ChartRow[]): SizeChart | undefined {
  if (rows.length < 3) return undefined;
  for (const dim of ['bust', 'waist', 'hips'] as BodyDim[]) {
    const vals = rows.map((r) => r[dim]).filter((v): v is Range => !!v);
    if (vals.length && vals.length !== rows.length) return undefined;
    for (let i = 1; i < vals.length; i++) if (vals[i][0] < vals[i - 1][0]) return undefined;
  }
  if (!rows[0].bust && !rows[0].waist) return undefined;
  return { rows };
}

/** The first clothing size chart that reads cleanly on a page, or undefined. */
export function parseSizeChart(html: string): SizeChart | undefined {
  for (const grid of tables(html)) {
    const chart = fromRowLayout(grid) ?? fromColumnLayout(grid);
    if (chart) return chart;
  }
  return undefined;
}
