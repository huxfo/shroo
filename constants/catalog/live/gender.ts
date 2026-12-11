/**
 * Which department a shop says a product is for, read from its Shopify
 * product type and tags. Plain code with no imports, shared by the nightly
 * catalogue build (`scripts/refreshCatalog.mjs`) and the catalogue server
 * (`server/`), so both read tags the same way.
 *
 * Shops write this in many shapes: `WOMENS`, `Gender_Mens`,
 * `categoryfields:mens`, `ATT|Womens|TRUE` next to `ATT|Mens|FALSE`, or
 * `Mens` and `Womens` together on a sock that suits anyone. So:
 *
 * - tags are split into plain words (`Gender_Mens` -> `gender`, `mens`), so
 *   underscores, colons and pipes can't hide a word;
 * - a tag that ends in `FALSE` says the opposite of its word, so it's skipped;
 * - size-guide tags (`block-size-guide-jeans-trousers-mens`) name a size
 *   chart, not who the piece is for, so they're skipped;
 * - a product tagged for both sides, or tagged `unisex` with no side named,
 *   is `'unisex'` and goes on both shop pages.
 *
 * Returns undefined when the shop says nothing either way.
 */
export type TaggedGender = 'women' | 'men' | 'unisex';

const WOMEN_WORD = /^(wom[ae]ns?\w*|ladies|lady|ladys|ladieswear|female|females)$/;
const MEN_WORD = /^(men|mens|menswear|mensclothing|male|males|gent|gents|gentlemen|gentlemens)$/;
const UNISEX_WORD = /^(unisex|genderless|genderneutral)$/;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’`]/g, '') // women's -> womens, men's -> mens
    .split(/[^a-z]+/)
    .filter(Boolean);
}

export function genderFromTags(productType: string | null | undefined, tags: string[] | string | null | undefined): TaggedGender | undefined {
  const list = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : [];
  const kept = list
    .map((t) => String(t).trim())
    .filter((t) => t && !/(^|[^a-z])false$/i.test(t) && !/size/i.test(t));
  let women = false;
  let men = false;
  let unisex = false;
  for (const w of words([productType ?? '', ...kept].join(' '))) {
    if (WOMEN_WORD.test(w)) women = true;
    else if (MEN_WORD.test(w)) men = true;
    else if (UNISEX_WORD.test(w)) unisex = true;
  }
  if (women && men) return 'unisex';
  if (women) return 'women';
  if (men) return 'men';
  return unisex ? 'unisex' : undefined;
}
