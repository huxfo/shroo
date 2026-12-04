/**
 * Turns a shop's product copy into something readable for the product page.
 *
 * Descriptions arrive as the shop's own lines joined with " · " (see
 * `descriptionOf` in `constants/catalog/live/shopify.ts`) and are messy in
 * every way shops are messy: marketing sentences, section headings ("How to
 * style:", "Features:"), SHOUTY spec lines ('HEEL HEIGHT: 3 inch " APPROX'),
 * sentences broken across lines, model and care notes. `describeProduct`
 * sorts every line into one of:
 *
 *   - features   — short points ("Fully lined", "Invisible side zip")
 *   - facts      — "label: value" lines ("Heel height: 3 inch approx"),
 *                  including the model and care notes
 *   - paragraphs — the prose
 * and drops headings and shop boilerplate (delivery, returns). Everything
 * stays in the shop's own words — tidied, never invented.
 */

export type Fact = { label: string; value: string };

export type ProductDescription = {
  /** Up to four short points for the top of the page. */
  highlights: string[];
  /** Every short feature point, in the shop's order. */
  features: string[];
  /** Label/value facts the shop states. */
  facts: Fact[];
  /** The prose, as whole sentences. */
  paragraphs: string[];
  /** The fabric, if the shop states it anywhere. */
  material?: string;
};

const HEADING = /^(features?|key features|details|product details|the details|description|product description|how to style|styling|style it|fit|fit (?:&|and) sizing|size (?:&|and) fit|sizing|fabric|fabric (?:&|and) care|materials?|composition|care|about|about this|overview|specs?|specifications|highlights?)\s*:?$/i;
const DROP = /\b(free (?:uk |us |au )?(?:delivery|shipping)|shipping|delivery|returns?|refunds?|exchange|afterpay|klarna|clearpay|zip pay|gift card|sku|style (?:no|number|code)|product code)\b/i;
const MODEL = /\b(model|wears|wearing|is wearing)\b.*\b(size|xs|s|m|l|xl|\d)\b/i;
const CARE = /\b(machine wash|hand wash|dry clean|wash (?:at|cold|warm)|do not (?:tumble|bleach|iron)|tumble dry|cool iron)\b/i;
const MARKETING = /^(step into|elevate|pair (?:it|this|with)|perfect for|meet |introducing|get the|shop |style it|make |complete |you'll|you will|our |this is|the perfect|designed (?:to|for)|crafted|turn heads|add some|bring|whether)/i;
const FABRIC_LABEL = /\b(fabric|fabrication|material|composition|content|made from)\b/i;

/** Sentence case for SHOUTY text; leaves normal text alone. */
function unshout(s: string): string {
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return s;
  const lower = s.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Tidy one line: bullets, stray quote marks, spacing, shouting, trailing colons. */
function tidy(raw: string): string {
  return unshout(
    raw
      .replace(/^[·•\-–*\s]+/, '')
      .replace(/\s+"\s+(?=[a-z])/gi, ' ') // 'inch " APPROX' → 'inch APPROX'
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim(),
  );
}

/** The shop's lines, with sentences that were broken across lines joined back up. */
export function descriptionLines(description: string | undefined): string[] {
  if (!description) return [];
  const raw = description.split(/\s+·\s+|\n|\s+•\s+/).map(tidy).filter((l) => l.length > 1);
  const out: string[] = [];
  for (const line of raw) {
    const prev = out[out.length - 1];
    // "Perfect for date nights, parties, and" + "homecoming!" → one sentence.
    if (prev && !/[.!?:)]$/.test(prev) && /^[a-z]/.test(line)) out[out.length - 1] = `${prev} ${line}`;
    else out.push(line);
  }
  const seen = new Set<string>();
  return out.filter((l) => {
    const k = l.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const wordCount = (s: string) => s.split(/\s+/).length;

/** Sort every line into features, facts and prose (see the file comment). */
export function describeProduct(description: string | undefined, known: { material?: string } = {}): ProductDescription {
  const features: string[] = [];
  const facts: Fact[] = [];
  const paragraphs: string[] = [];
  let material = known.material;

  for (const line of descriptionLines(description)) {
    if (HEADING.test(line) || DROP.test(line)) continue;

    const kv = /^([A-Za-z][A-Za-z &/'()-]{1,30}):\s*(.+)$/.exec(line);
    if (kv && wordCount(kv[1]) <= 4 && kv[2].length <= 90 && !HEADING.test(`${kv[1]}:`)) {
      const label = capitalise(kv[1].trim().toLowerCase());
      // Shouted words inside a value ("3 inch APPROX") come down; short codes (UK, PU) stay.
      const value = kv[2].replace(/\s*\.$/, '').replace(/\b[A-Z]{4,}\b/g, (w) => w.toLowerCase()).trim();
      if (FABRIC_LABEL.test(label)) material ??= value;
      else facts.push({ label, value });
      continue;
    }
    // "How to style: Pair this with…" — a heading glued to prose.
    const glued = /^([A-Za-z][A-Za-z &'-]{1,24}):\s*(.+)$/.exec(line);
    const text = glued && HEADING.test(`${glued[1]}:`) ? glued[2] : line;

    if (MODEL.test(text) && text.length <= 140) {
      facts.push({ label: 'Model', value: text.replace(/\.$/, '') });
      continue;
    }
    if (CARE.test(text) && text.length <= 120) {
      facts.push({ label: 'Care', value: text.replace(/\.$/, '') });
      continue;
    }
    const isFeature = text.length <= 70 && !MARKETING.test(text) && !/!/.test(text) && wordCount(text) <= 10;
    if (isFeature) {
      if (material && text.toLowerCase().includes(material.toLowerCase())) continue;
      features.push(text.replace(/\.$/, ''));
    } else {
      paragraphs.push(text);
    }
  }

  const highlights = features.slice(0, 4);
  // Too few points to scan? Lead with the first sentence of the prose — whole, never cut.
  if (highlights.length < 2 && paragraphs.length) {
    const first = /^.+?[.!?](?=\s|$)/.exec(paragraphs[0])?.[0] ?? paragraphs[0];
    if (first.length <= 140) highlights.unshift(first);
  }

  return { highlights, features, facts, paragraphs, material };
}

// ---------------------------------------------------------------------------
//  Sizes
// ---------------------------------------------------------------------------

const LETTER_RANK: Record<string, number> = { '4XS': 0, XXXS: 1, '3XS': 1, XXS: 2, '2XS': 2, XS: 3, S: 4, M: 5, L: 6, XL: 7, XXL: 8, '2XL': 8, XXXL: 9, '3XL': 9, '4XL': 10, '5XL': 11 };

/** Where a size label sorts: letters by size, numbers by value, anything else keeps its place. */
function sizeRank(label: string): number | undefined {
  const t = label.trim().toUpperCase().replace(/\s*\+$/, '');
  const first = t.split(/\s*[/\-–]\s*/)[0].replace(/^(EXTRA )?SMALL$/, (m) => (m.startsWith('EXTRA') ? 'XS' : 'S'));
  if (first in LETTER_RANK) return LETTER_RANK[first] + (t.includes('/') ? 0.5 : 0);
  const n = /(\d+(?:\.\d)?)/.exec(t);
  return n ? 100 + Number(n[1]) : undefined;
}

/** Sizes smallest to largest ("4, 6, 8 … 20" rather than "10, 12 … 4, 6, 8"). Unreadable labels keep their order. */
export function sortSizes<T>(items: T[], labelOf: (t: T) => string): T[] {
  const ranked = items.map((item, i) => ({ item, i, r: sizeRank(labelOf(item)) }));
  if (ranked.some((x) => x.r === undefined)) return items;
  return ranked.sort((a, b) => a.r! - b.r! || a.i - b.i).map((x) => x.item);
}

/** "UK 3 / EU 36 / US 5" → "UK 3": multi-system shoe labels shown by their first system. */
export function shortSize(label: string): string {
  return /\s\/\s/.test(label) ? label.split(/\s\/\s/)[0] : label;
}

