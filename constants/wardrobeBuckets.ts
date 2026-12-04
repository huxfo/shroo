import type { Product } from '@/constants/catalog';

/**
 * Auto-sorts a saved item into a wardrobe section based on what it actually is —
 * so summery things land together, winter layers together, and so on. The user
 * can still move things or make their own sections.
 */

type Bucket = { name: string; test: RegExp };

const BUCKETS: Bucket[] = [
  {
    name: 'going out',
    test: /sequin|rhinestone|sparkl|satin|\bslip dress|bodycon|corset|mesh|going.?out|party|club|cut.?out|halter|backless|feather|metallic/,
  },
  {
    name: 'summer pieces',
    test: /linen|sheer|crochet|broderie|\bcrop|\bmini\b|sundress|\bshort(s|ie)?\b|micro short|tank|cami|bikini|swim|sarong|sleeveless|beach|playsuit|romper|poplin|seersucker|gauze|eyelet/,
  },
  {
    name: 'winter layers',
    test: /wool|cashmere|alpaca|mohair|\bknit|sweater|jumper|cardigan|\bcoat|trench|parka|puffer|padded|quilted|fleece|hoodie|sweatshirt|thermal|scarf|shearling|teddy|faux fur|fur\b|chunky/,
  },
  { name: 'denim', test: /denim|\bjeans?\b|jorts/ },
  {
    name: 'workwear',
    test: /blazer|tailored|\btrouser|\bsuit\b|waistcoat|pinstripe|oxford|button.?up|\bshirt\b|midi skirt|pencil skirt|smart/,
  },
  { name: 'dresses', test: /\bdress(es)?\b|\bgown\b|\bmaxi\b|\bmidi\b/ },
  { name: 'the basics', test: /\bbasic|\bplain\b|essential|\btee\b|t.?shirt|crew.?neck|ribbed tank|\bstaple/ },
];

export function wardrobeBucket(p: Pick<Product, 'title' | 'description' | 'color' | 'icon'>): string {
  if (p.icon === 'footsteps-outline' || p.icon === 'bag-handle-outline') return 'shoes & bags';
  const hay = `${p.title} ${p.description} ${p.color}`.toLowerCase();
  for (const b of BUCKETS) if (b.test.test(hay)) return b.name;
  return 'everyday';
}
