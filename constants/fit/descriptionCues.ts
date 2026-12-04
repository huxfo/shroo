/**
 * Reads what a shop writes in a product description for anything that says
 * how the piece fits — in the shop's own words, nothing invented:
 *
 *   - model statements: "Model wears size extra small and is 5'7",
 *     "Ash is 166cm & wears an XS", "Model measurements: Height 5'9", Bust 33",
 *     Waist 25.5", Hips 37.5"… wears XS". Across a whole shop these calibrate
 *     how its labels run (`calibration.ts`); on one product, a model in a
 *     bigger or smaller label than usual for the shop says this piece runs off.
 *   - plain fit warnings: "runs small", "size up", "true to size", "runs
 *     smaller than our standard sizing".
 *   - fabric and cut: stretch vs non-stretch, bodycon/fitted vs relaxed/boxy/
 *     oversized — how forgiving the piece is, and whether sizing down works.
 */

export type ModelStatement = {
  /** The size label the model wears, as written ("XS", "S", "8", "UK 10"). */
  label: string;
  heightCm?: number;
  bustCm?: number;
  waistCm?: number;
  hipsCm?: number;
};

export type Stretch = 'stretch' | 'none';
export type Silhouette = 'fitted' | 'relaxed' | 'oversized';

export type FitCues = {
  /** Size steps the description says to move: +1 "size up", +0.5 "runs small", −0.5 "runs large"… */
  shift: number;
  /** The description explicitly says it's true to size. */
  trueToSize: boolean;
  stretch?: Stretch;
  silhouette?: Silhouette;
  models: ModelStatement[];
  /** Short quotes of what was read, for the "why" line. */
  evidence: string[];
};

const strip = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;|&#34;|&rdquo;|&ldquo;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;|’|‘/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

/** 5'7, 5ft 7, 5' 8.5", 170cm, 1.70m → cm. */
export function parseHeight(text: string): number | undefined {
  const cm = /\b(1[4-9]\d|20\d)\s?cm\b/i.exec(text);
  if (cm) return Number(cm[1]);
  const m = /\b(1\.[4-9]\d?)\s?m\b/i.exec(text);
  if (m) return Math.round(Number(m[1]) * 100);
  const ft = /\b([4-6])\s?(?:ft|foot|feet|')\s?(\d{1,2}(?:\.\d)?)?\s?(?:in|inches|")?/i.exec(text);
  if (ft) return Math.round((Number(ft[1]) * 12 + Number(ft[2] ?? 0)) * 2.54);
  return undefined;
}

/** "33"", "33 in", "84cm" after a body word → cm. */
function measure(text: string, word: RegExp): number | undefined {
  const rx = new RegExp(`${word.source}\\s*:?\\s*(\\d{2,3}(?:\\.\\d)?)\\s?(cm|in|inches|")?`, 'i');
  const m = rx.exec(text);
  if (!m) return undefined;
  const n = Number(m[1]);
  const unit = m[2]?.toLowerCase();
  const isCm = unit === 'cm' || (!unit && n > 50);
  const cm = isCm ? n : n * 2.54;
  return cm >= 55 && cm <= 160 ? Math.round(cm) : undefined;
}

const SIZE_WORD =
  "(?:size\\s+)?((?:uk|us|au|eu)\\s?\\d{1,2}|\\d{1,2}|(?:xxx|xx|x|extra|double x)[- ]?(?:small|large)|small|medium|large|[2-4]?x{0,3}[sml]\\b|xxs|xs|xl|xxl|one size)";
const WEARS = new RegExp(`\\b(?:wears?|wearing|is wearing|is in|in a|modell?ing)\\s+(?:a\\s+|an\\s+|the\\s+)?(?:size\\s+|a size\\s+)?${SIZE_WORD}`, 'gi');

/** Every "model wears …" statement in a description, with any measurements given near it. */
export function modelStatements(description: string | undefined): ModelStatement[] {
  if (!description) return [];
  const text = strip(description);
  const out: ModelStatement[] = [];
  // Only sentences about a model/person — a "wears" elsewhere ("wears well") isn't one.
  const sentences = text.split(/(?<=[.•|·!?])\s+|\s+•\s+|\n/);
  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i];
    WEARS.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = WEARS.exec(sentence))) {
      const label = m[1].trim();
      if (/^one size$/i.test(label)) continue;
      // Measurements and height are often in the same sentence or the next one.
      const near = `${sentences[i - 1] ?? ''} ${sentence} ${sentences[i + 1] ?? ''}`;
      if (!/\b(model|wears|she|he|[A-Z][a-z]+ is)\b/.test(near)) continue;
      out.push({
        label,
        heightCm: parseHeight(near),
        bustCm: measure(near, /\b(?:bust|chest)/),
        waistCm: measure(near, /\bwaist/),
        hipsCm: measure(near, /\bhips?/),
      });
    }
  }
  // "Both models wear size XS" etc. can repeat the same statement — keep distinct ones.
  const seen = new Set<string>();
  return out.filter((s) => {
    const k = `${s.label.toLowerCase()}|${s.heightCm ?? ''}|${s.bustCm ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const RULES: { rx: RegExp; shift: number; quote: string }[] = [
  { rx: /\b(size up|sizing up|go up a size|one size up|order (?:a|one) size up|recommend(?:ed)? (?:going|sizing) up)\b/i, shift: 1, quote: 'says to size up' },
  { rx: /\bruns? (?:very |really |quite )?small\b|\bfits? small\b|\bsmall(?:er)? (?:fit|fitting)\b|\bsmaller than (?:our |your )?(?:usual|standard|normal|regular)\b|\bon the small side\b/i, shift: 0.5, quote: 'says it runs small' },
  { rx: /\b(size down|sizing down|go down a size|one size down)\b/i, shift: -1, quote: 'says to size down' },
  { rx: /\bruns? (?:very |really |quite )?(?:large|big)\b|\bfits? (?:large|big)\b|\bgenerous(?:ly)? (?:fit|fitting|sized|cut)\b|\blarger than (?:our |your )?(?:usual|standard|normal)\b/i, shift: -0.5, quote: 'says it runs large' },
];

/** Everything a description says about fit. */
export function fitCues(description: string | undefined, title = ''): FitCues {
  const text = strip(`${title} . ${description ?? ''}`);
  const evidence: string[] = [];
  let shift = 0;
  for (const r of RULES) {
    if (r.rx.test(text)) {
      shift += r.shift;
      evidence.push(r.quote);
    }
  }
  const trueToSize = /\b(true to size|fits true|tts)\b/i.test(text);
  if (trueToSize && shift === 0) evidence.push('says it fits true to size');

  let stretch: Stretch | undefined;
  if (/\b(non[- ]?stretch|no stretch|zero stretch|rigid|not stretchy)\b/i.test(text)) stretch = 'none';
  else if (/\b(stretch|stretchy|elastane|spandex|lycra|elasticated|elastic waist|ribbed knit|jersey)\b/i.test(text)) stretch = 'stretch';

  let silhouette: Silhouette | undefined;
  if (/\b(oversized?|over-sized|boxy|slouchy|baggy)\b|coupe (?:tr[eè]s )?large/i.test(text)) silhouette = 'oversized';
  else if (/\b(relaxed|loose[- ]?fit(?:ting)?|easy fit|wide leg|flowy|floaty)\b/i.test(text)) silhouette = 'relaxed';
  else if (/\b(bodycon|body[- ]hugging|figure[- ]hugging|fitted|slim[- ]fit|skinny|corset|tight[- ]fit(?:ting)?|second[- ]skin)\b/i.test(text)) silhouette = 'fitted';

  return { shift, trueToSize, stretch, silhouette, models: modelStatements(description), evidence };
}
