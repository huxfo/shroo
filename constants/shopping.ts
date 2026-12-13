/**
 * Sorting and filtering for the shopping views — search results and the
 * women / men shop pages. Shopping is about efficiency: sort by price,
 * narrow to what's on sale, in stock or under £50, and by garment type.
 */
import { categoryFor, type Category, type Product } from './catalog';
import { DEPARTMENT_PICKS } from './departmentPicks';
import { convertToGBPMinor } from './exchangeRates';

export type ShopSort = 'relevance' | 'price-asc' | 'price-desc';
export type ShopFilters = { sale: boolean; inStock: boolean; under50: boolean };

export const NO_FILTERS: ShopFilters = { sale: false, inStock: false, under50: false };

export const SORTS: { key: ShopSort; label: string }[] = [
  { key: 'relevance', label: 'best match' },
  { key: 'price-asc', label: 'price: low to high' },
  { key: 'price-desc', label: 'price: high to low' },
];

export const FILTERS: { key: keyof ShopFilters; label: string }[] = [
  { key: 'sale', label: 'on sale' },
  { key: 'inStock', label: 'in stock' },
  { key: 'under50', label: 'under £50' },
];

/** Garment groups for the shop pages, in the order shown. */
export const GARMENTS: { key: Category | 'all'; label: string }[] = [
  { key: 'all', label: 'everything' },
  { key: 'top', label: 'tops' },
  { key: 'knit', label: 'knitwear' },
  { key: 'jacket', label: 'jackets & coats' },
  { key: 'jeans', label: 'trousers & jeans' },
  { key: 'skirt', label: 'dresses & skirts' },
  { key: 'shoes', label: 'shoes' },
];

/** Unmistakably women's / men's from the product name alone. */
const WOMENS =
  /\b(women'?s?|womens|ladies|dress|dresses|skirts?|skorts?|bras?|bralettes?|corsets?|bustiers?|bodysuits?|bodycon|babydoll|heels?|heeled|stilettos?|thongs?|knickers|blouses?|camis?|camisoles?|leggings|tights|stockings|lingerie|negligee|chemise|playsuits?|rompers?|halter(neck)?|crop tops?|cropped tops?|bolero|shrug|maternity|bikinis?|kitten heels?)\b/i;
const MENS = /\b(men'?s|mens)\b/i;
/** Untagged pieces from shops that sell (almost) only to one side. */
const SHOP_LEAN: Record<string, 'women' | 'men'> = {
  // Women-led shops that rarely tag a department — their untagged stock is women's.
  'Public Desire': 'women',
  'Dolls Kill': 'women',
  "Kate's Clothing": 'women',
  Killstar: 'women',
  Disturbia: 'women',
  Jigsaw: 'women',
  'Hell Bunny': 'women',
  Collectif: 'women',
  // Shops that publish no department tags at all, whose range is women's.
  Maebe: 'women',
  'Lucy & Yak': 'women',
  // Men-led shops, the same the other way round.
  'Oi Polloi': 'men',
  'Private White V.C.': 'men',
  Represent: 'men',
  'Wax London': 'men',
  'This Thing Of Ours': 'men',
  // Mixed shops whose untagged stock is one side's: Clints, Soot and Ty and
  // Stuart Trevor's untagged pieces are menswear; Pop Boutique tags or names
  // its women's pieces, so its untagged shirts and tees are men's; Run & Fly's
  // untagged flares, dungarees and tops are women's (its shirts are men's, see
  // SHOP_MENS_CUT).
  Clints: 'men',
  'Soot and Ty': 'men',
  'Stuart Trevor': 'men',
  'Pop Boutique': 'men',
  'Run & Fly': 'women',
};

/**
 * Shops that only sell to one side, whatever their tags say. Sister Jane is a
 * women's label; its "Menswear Blouses" are a style, not a department.
 */
const SHOP_ONLY: Record<string, 'women' | 'men'> = {
  'Sister Jane': 'women',
};

/** Accessories anyone wears: fine on both pages when nothing else decides. */
const FOR_ANYONE = /\b(beanies?|hats?|caps?|snapbacks?|socks?|scarf|scarves|gloves|mittens|toque|skullcap)\b/i;

/**
 * Untagged pieces a mixed shop only makes in a men's cut. Run & Fly tags
 * nothing; its dresses and pinafores are women's, its button-up shirts are
 * men's, and the rest (tees, jumpers, dungarees) suit anyone.
 */
const SHOP_MENS_CUT: Record<string, RegExp> = {
  'Run & Fly': /\bshirts?\b/i,
};

/**
 * Which shop page(s) a product belongs on. A piece checked by hand
 * (`DEPARTMENT_PICKS`) goes where it was put. Otherwise a name that says "women's",
 * "men's" or "unisex" outright comes first; then what the shop itself said
 * (`Product.gender`, including single-department shops, and `'unisex'` for a
 * piece tagged for both); then a clear word in the name ("dress", "corset");
 * then the shop's lean. A shop that sells to one side only (`SHOP_ONLY`)
 * beats its own tags. Anything still undecided goes on both pages only if
 * it's an accessory anyone wears (beanies, socks); any other undecided piece
 * goes on neither, so each page only shows what's for that side. It can
 * still be found in search and under "everything".
 */
export function departmentsOf(p: Pick<Product, 'gender' | 'title' | 'brand'>): ('women' | 'men')[] {
  // A piece someone has checked by hand (constants/departmentPicks.ts) wins.
  const pick = DEPARTMENT_PICKS[p.brand]?.[p.title];
  if (pick) return pick === 'both' ? ['women', 'men'] : pick === 'none' ? [] : [pick];
  const only = SHOP_ONLY[p.brand];
  if (only) return [only];
  // A name that says outright whose it is beats any shop-wide label
  // (True Classic is tagged a men's shop, but sells a "Womens" range too).
  // One that names both ("Ladies & Mens Tee") is for both.
  const saysWomen = /\b(wom[ae]n'?s?|ladies)\b/i.test(p.title);
  const saysMen = MENS.test(p.title);
  if (saysWomen && saysMen) return ['women', 'men'];
  if (saysWomen) return ['women'];
  if (saysMen) return ['men'];
  if (/\bunisex\b/i.test(p.title)) return ['women', 'men'];
  if (p.gender === 'unisex') return ['women', 'men'];
  if (p.gender === 'women' || p.gender === 'men') return [p.gender];
  if (WOMENS.test(p.title)) return ['women'];
  if (SHOP_MENS_CUT[p.brand]?.test(p.title)) return ['men'];
  const lean = SHOP_LEAN[p.brand];
  if (lean) return [lean];
  return FOR_ANYONE.test(p.title) ? ['women', 'men'] : [];
}

/**
 * Sort key: the shop's confirmed price where it's in, else the price when
 * the catalogue was captured (ordering only — a tile only ever shows a
 * confirmed price).
 */
function priceKey(p: Product): number | undefined {
  return p.priceMinor ?? (p.capturedPrice ? convertToGBPMinor(p.capturedPrice.minor, p.capturedPrice.currency) : undefined);
}

/**
 * Filter and sort `items`, judging each by its live version (`resolve`).
 * Unpriced items go last in a price sort.
 */
export function sortAndFilter<T extends Product>(
  items: T[],
  resolve: (p: T) => Product,
  sort: ShopSort,
  filters: ShopFilters,
  garment: Category | 'all' = 'all',
): T[] {
  const live = items.map((it) => ({ it, p: resolve(it) }));
  const kept = live.filter(({ p }) => {
    if (garment !== 'all' && categoryFor(undefined, p.title) !== garment) return false;
    if (filters.sale && !p.wasPrice) return false;
    if (filters.inStock && p.availability.known && !p.availability.inStock) return false;
    if (filters.under50) {
      const k = priceKey(p);
      if (!(k !== undefined && k <= 5000)) return false;
    }
    return true;
  });
  if (sort !== 'relevance') {
    const dir = sort === 'price-asc' ? 1 : -1;
    kept.sort((a, b) => {
      const ka = priceKey(a.p);
      const kb = priceKey(b.p);
      return ka === undefined ? 1 : kb === undefined ? -1 : dir * (ka - kb);
    });
  }
  return kept.map((x) => x.it);
}

/**
 * What kind of thing a piece is, for the menu's sub-sections and the shop
 * pages' chips ("dresses", "t-shirts", "bras"…). Read from clear words in the
 * product's own name — a piece can be more than one kind (a "denim
 * shirt jacket"), and one with no clear word is simply in none of them (it's
 * still under "shop all").
 */
export type Kind = { key: string; label: string; departments: ('women' | 'men')[]; test: (text: string) => boolean };

const words = (re: RegExp, unless?: RegExp) => (text: string) => re.test(text) && !(unless && unless.test(text));
const W: ('women' | 'men')[] = ['women'];
const M: ('women' | 'men')[] = ['men'];
const B: ('women' | 'men')[] = ['women', 'men'];

export const KINDS: Kind[] = [
  { key: 'dresses', label: 'dresses', departments: W, test: words(/\b(dress|dresses|gown|gowns)\b/i, /\bdress(y)? (shirt|sock|shoe|pant|trouser)s?\b/i) },
  { key: 'tops', label: 'tops', departments: W, test: words(/\b(tops?|cami|camis|camisoles?|tanks?|vest tops?|bodysuits?|corset tops?|bustiers?|crop)\b/i, /\b(tank ?top)? ?(swim|bikini)\b/i) },
  { key: 't-shirts', label: 't-shirts', departments: B, test: words(/\b(t-?shirts?|tees?|tee shirts?|crew ?necks?|crews|henleys?)\b/i, /\b(bras?|sweat ?shirts?|sweaters?|knit|jumpers?|crew neck sweat\w*|crew neck knit\w*)\b/i) },
  { key: 'shirts', label: 'shirts', departments: B, test: words(/\b(shirts?|blouses?|overshirts?|shackets?)\b/i, /\b(t-?shirts?|tee shirts?|sweatshirts?)\b/i) },
  { key: 'polos', label: 'polos', departments: M, test: (t) => /\bpolos?\b/i.test(t.replace(/\bpolo ralph lauren\b/gi, '')) },
  { key: 'knitwear', label: 'knitwear', departments: B, test: words(/\b(knit|knits|knitted|knitwear|jumpers?|sweaters?|cardigans?|pullovers?|rollnecks?|turtlenecks?)\b/i) },
  { key: 'hoodies', label: 'hoodies & sweatshirts', departments: B, test: words(/\b(hoodies?|hoody|sweatshirts?|crewneck sweat|zip[- ]ups?|quarter[- ]zips?|half[- ]zips?|fleeces?|tracksuits?)\b/i) },
  { key: 'jackets', label: 'jackets & coats', departments: B, test: words(/\b(jackets?|coats?|blazers?|bombers?|parkas?|trench|gilets?|puffers?|overcoats?|anoraks?|windbreakers?|shackets?|macs?)\b/i, /\b(coat ?hanger|top ?coat)\b/i) },
  { key: 'jeans', label: 'jeans', departments: B, test: words(/\b(jeans?|jorts)\b/i) },
  { key: 'trousers', label: 'trousers', departments: B, test: words(/\b(trousers?|pants?|chinos?|cargos?|slacks|joggers?|sweatpants?|leggings|flares)\b/i, /\b(boxer|underwear|swim|pyjama|pajama)\b/i) },
  { key: 'skirts', label: 'skirts', departments: W, test: words(/\b(skirts?|skorts?)\b/i) },
  { key: 'shorts', label: 'shorts', departments: B, test: words(/\b(shorts?|jorts|hot ?pants)\b/i, /\b((boxer|board|swim|pyjama|pajama)\s*shorts?|short[- ]sleeved?|short length|short coat|boy ?shorts?)\b/i) },
  { key: 'co-ords', label: 'co-ords & sets', departments: W, test: words(/\b(co-?ords?|two[- ]piece|2[- ]piece|matching set|sets?)\b/i, /\b(\d+-pack|pack of)\b/i) },
  { key: 'jumpsuits', label: 'jumpsuits & playsuits', departments: W, test: words(/\b(jumpsuits?|playsuits?|rompers?|unitards?|catsuits?)\b/i) },
  { key: 'swimwear', label: 'swimwear', departments: B, test: words(/\b(bikinis?|swim|swimsuits?|swimwear|one[- ]piece|board ?shorts|swim ?shorts|trunks)\b/i, /\bwet ?suit\b/i) },
  { key: 'bras', label: 'bras', departments: W, test: words(/\b(bras?|bralettes?|bralets?)\b/i, /\b(bikini|swim)\b/i) },
  { key: 'lingerie', label: 'lingerie', departments: W, test: words(/\b(lingerie|thongs?|g-?strings?|knickers|briefs?|boy ?shorts?|hipsters?|panty|panties|suspenders?|garters?|babydoll|chemise|negligee|teddy|bralettes?|bras?|basques?)\b/i, /\b(boxer|trunk|swim|bikini)\b/i) },
  { key: 'nightwear', label: 'nightwear', departments: B, test: words(/\b(pyjamas?|pajamas?|pjs|nightwear|nightdress|nightie|loungewear|sleep ?set|robes?|dressing gowns?)\b/i) },
  { key: 'underwear', label: 'underwear', departments: M, test: words(/\b(boxers?|boxer briefs?|briefs|trunks|underwear|undershirts?)\b/i, /\bswim\b/i) },
  { key: 'socks', label: 'socks', departments: B, test: words(/\bsocks?\b/i) },
  { key: 'shoes', label: 'shoes', departments: B, test: words(/\b(shoes?|trainers?|sneakers?|boots?|heels?|heeled|loafers?|mules?|sandals?|flats|clogs|slides|slippers?|pumps|brogues|derbys?|espadrilles)\b/i, /\b(boot ?cut|bootcut|shoe ?bag|heel ?pads?)\b/i) },
  { key: 'hats', label: 'hats', departments: B, test: words(/\b(hats?|caps?|beanies?|beanys?|berets?|bucket hats?|snapbacks?)\b/i, /\b(cap ?sleeves?|toe ?caps?)\b/i) },
];

export const kindByKey = new Map(KINDS.map((k) => [k.key, k]));

/** The kinds for a department's menu and chips, in display order. */
export function kindsFor(department: 'women' | 'men' | 'all'): Kind[] {
  return department === 'all' ? KINDS : KINDS.filter((k) => k.departments.includes(department));
}

/**
 * The kinds gathered into a handful of families, so the menu and the shop
 * pages read as a short, scannable index ("tops", "bottoms", "shoes &
 * extras") rather than one list of twenty-odd words. Purely presentational —
 * a kind's own page and matching are unchanged.
 */
export type KindGroup = { key: string; label: string; kinds: Kind[] };

const GROUPS: { key: string; label: string; kinds: string[] }[] = [
  { key: 'tops', label: 'tops', kinds: ['tops', 't-shirts', 'shirts', 'polos'] },
  { key: 'layers', label: 'layers', kinds: ['knitwear', 'hoodies', 'jackets'] },
  { key: 'bottoms', label: 'bottoms', kinds: ['jeans', 'trousers', 'skirts', 'shorts'] },
  { key: 'dresses', label: 'dresses & sets', kinds: ['dresses', 'co-ords', 'jumpsuits'] },
  { key: 'under', label: 'underwear & sleep', kinds: ['bras', 'lingerie', 'underwear', 'nightwear', 'socks'] },
  { key: 'extras', label: 'shoes & extras', kinds: ['shoes', 'swimwear', 'hats'] },
];

/** A department's kinds, family by family, in display order — families it has nothing in are left out. */
export function kindGroupsFor(department: 'women' | 'men' | 'all'): KindGroup[] {
  const allowed = new Set(kindsFor(department).map((k) => k.key));
  return GROUPS.map((g) => ({
    key: g.key,
    label: g.label,
    kinds: g.kinds.filter((k) => allowed.has(k)).map((k) => kindByKey.get(k)!),
  })).filter((g) => g.kinds.length > 0);
}

/** What people are searching for — the prompts in the search panel and on the home page. */
export const TRENDING_SEARCHES = ['barrel leg jeans', 'sheer top', 'ballet flats', 'oversized blazer', 'baby tee', 'cargo maxi skirt'];

/** Whether `p` is this kind — matched against its name. */
export function isKind(p: Pick<Product, 'title'>, kind: Kind): boolean {
  return kind.test(p.title);
}
