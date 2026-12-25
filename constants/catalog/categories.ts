/**
 * Category classification — purely presentational.
 *
 * Maps a retailer's own `product_type` onto one of a handful of buckets, which
 * pick a tile icon and group wardrobe items. It makes no claim about the
 * garment: no price band, no material, no fit advice.
 *
 * (It used to carry all three. A "jacket" came with a hard-coded
 * `materials: ['faux suede, cupro lining', …]` list and a blurb, and every
 * product got one picked by hashing its id — so the app asserted a fabric and a
 * fit opinion for items nobody had ever inspected. Material and copy now come
 * from the retailer or not at all; see `live/shopify.ts`.)
 */

export type Icon = 'shirt-outline' | 'footsteps-outline' | 'bag-handle-outline';

export type Category = 'jacket' | 'jeans' | 'top' | 'skirt' | 'knit' | 'shoes' | 'bag' | 'piece';

export const CATEGORY_ICON: Record<Category, Icon> = {
  jacket: 'shirt-outline',
  jeans: 'shirt-outline',
  top: 'shirt-outline',
  skirt: 'shirt-outline',
  knit: 'shirt-outline',
  shoes: 'footsteps-outline',
  bag: 'bag-handle-outline',
  piece: 'shirt-outline',
};

/** Fallback classifier over free text, for when a retailer states no type. */
const PATTERNS: [RegExp, Category][] = [
  [/jacket|blazer|bomber|coat|trench|parka|suede/, 'jacket'],
  [/jean|denim|trouser|pant|cargo|chino|short|legging|jogger/, 'jeans'],
  [/knit|sweater|jumper|cardigan|hoodie|waffle|sweatshirt/, 'knit'],
  [/tee|top|shirt|tank|blouse|cami|corset|bodysuit|bikini/, 'top'],
  [/skirt|dress|slip|playsuit|jumpsuit|romper/, 'skirt'],
  [/flat|ballet|mary jane|loafer|shoe|sneaker|boot|mule|heel/, 'shoes'],
  [
    /bag|tote|shoulder|purse|clutch|crossbody|accessor|necklace|earring|belt|hat|scarf|wallet|backpack|briefcase|weekender|bangle|bracelet|headband|headwear|beanie|sweatband|sunglasses|card\s*case|bottle\s*holder/,
    'bag',
  ],
];

/** Explicit `product_type` → category. The types these six shops actually publish. */
const TYPE_CATEGORY: Record<string, Category> = {
  dresses: 'skirt', dress: 'skirt', 'mini dresses': 'skirt', 'midi dresses': 'skirt',
  'maxi dresses': 'skirt', 'maxi and midi dresses': 'skirt', 'long sleeve dresses': 'skirt',
  'halterneck dresses': 'skirt', 'bandeau dresses': 'skirt', 'one shoulder dresses': 'skirt',
  'sequin dresses': 'skirt', 'little black dresses': 'skirt', 'bardot dresses': 'skirt',
  'printed dresses': 'skirt',
  skirts: 'skirt', skirt: 'skirt', 'mini skirts': 'skirt', 'midi skirts': 'skirt',
  'maxi skirts': 'skirt', 'maxi and midi skirts': 'skirt', 'denim skirts': 'skirt',
  'a line skirts': 'skirt', 'sequin skirts': 'skirt', skort: 'skirt', skorts: 'skirt',
  playsuits: 'skirt', jumpsuits: 'skirt', jumpsuit: 'skirt', romper: 'skirt', rompers: 'skirt',
  'all in ones': 'skirt', sets: 'skirt', 'swim coverups': 'skirt',

  tops: 'top', top: 'top', 'woven tops': 'top', 'tank top': 'top', 'halterneck tops': 'top',
  't shirt': 'top', tees: 'top', 'cami tops': 'top', 'vest tops': 'top', 'long sleeve tops': 'top',
  'graphic tops': 'top', 'printed tops': 'top', blouses: 'top', blouse: 'top',
  'one shoulder tops': 'top', corset: 'top', 'corset tops': 'top', 'sequin tops': 'top',
  'bandeau tops': 'top', 'plunge tops': 'top', 'wrap tops': 'top', 'open back tops': 'top',
  'bardot tops': 'top', 'crop tops': 'top', 'crop top': 'top', 'basic tops': 'top',
  'lace tops': 'top', 'butterfly top': 'top', 'going out tops': 'top', 'batwing tops': 'top',
  'multi wear top': 'top', 'high neck tops': 'top', shirt: 'top', 'shirts and blouses': 'top',
  strapless: 'top', bodysuits: 'top', bodysuit: 'top', bardot: 'top', halterneck: 'top',
  bandeau: 'top',

  'knit tops': 'knit', 'knitted top': 'knit', 'knitted tops': 'knit', knitwear: 'knit',
  jumpers: 'knit', sweater: 'knit', cardigans: 'knit', cardigan: 'knit', 'crop cardigans': 'knit',
  'bardot jumpers': 'knit', sweatshirt: 'knit', sweatshirts: 'knit', hoodie: 'knit', hoodies: 'knit',

  pants: 'jeans', jeans: 'jeans', denim: 'jeans', sweatpants: 'jeans',
  'wide leg trousers': 'jeans', 'capri trousers': 'jeans', 'roomy jeans': 'jeans',
  'tailored trousers': 'jeans', 'parallel jeans': 'jeans', 'short jeans': 'jeans',
  'flared jeans': 'jeans', 'flared trousers': 'jeans', 'low rise trousers': 'jeans',
  trousers: 'jeans', leggings: 'jeans', joggers: 'jeans', jorts: 'jeans', 'low rise jeans': 'jeans',
  'trousers and shorts': 'jeans', bottoms: 'jeans', shorts: 'jeans', 'micro shorts': 'jeans',
  'hot pants': 'jeans', 'tailored shorts': 'jeans',

  outerwear: 'jacket', jackets: 'jacket', jacket: 'jacket', coats: 'jacket',
  'coats and jackets': 'jacket', 'trench coats': 'jacket', 'faux leather jackets': 'jacket',
  'faux fur jackets': 'jacket', blazers: 'jacket', 'denim jackets': 'jacket',

  shoes: 'shoes', heels: 'shoes', boots: 'shoes', footwear: 'shoes', sneakers: 'shoes', flats: 'shoes',

  bags: 'bag', bag: 'bag', 'laptop bags': 'bag', 'tote bag': 'bag', accessories: 'bag',
  sunglasses: 'bag', necklace: 'bag', necklaces: 'bag', earrings: 'bag', bracelet: 'bag',
  'bracelets and cuffs': 'bag', 'hair accessories': 'bag', belts: 'bag', belt: 'bag', rings: 'bag',
  ring: 'bag', hats: 'bag', hat: 'bag', hairclip: 'bag', 'hand chain': 'bag', 'arm cuff': 'bag',
  headband: 'bag', headbands: 'bag', glasses: 'bag', scarves: 'bag', scarf: 'bag', sarongs: 'bag',
  keychains: 'bag', 'belly chain': 'bag', 'head scarf': 'bag', 'pet accessories': 'bag',
  'pet collar': 'bag', 'pet clothes': 'bag',

  swimwear: 'top', swim: 'top', swimsuits: 'top', tankini: 'top', 'swim tops': 'top',
  'swimwear top': 'top', 'bikini tops': 'top',
  'bikini bottoms': 'jeans', 'swimwear bottom': 'jeans', 'swim shorts': 'jeans',

  intimates: 'piece', lingerie: 'piece', 'lingerie and nightwear': 'piece', bras: 'piece',
  bra: 'piece', thongs: 'piece', underwear: 'piece', 'sleep set': 'piece', socks: 'piece',
  'socks and hosiery': 'piece', tights: 'piece', 'leg warmers': 'piece', activewear: 'piece',
  active: 'piece', unpublished: 'piece', specialty: 'piece', clothing: 'piece', rewards: 'piece',
  baddest: 'piece', beauty: 'piece',
};

export function categoryFor(productType: string | undefined, title: string): Category {
  const key = productType?.trim().toLowerCase();
  if (key && TYPE_CATEGORY[key]) return TYPE_CATEGORY[key];
  const haystack = `${key ?? ''} ${title}`.toLowerCase();
  return PATTERNS.find(([re]) => re.test(haystack))?.[1] ?? 'piece';
}

export function iconFor(productType: string | undefined, title: string): Icon {
  return CATEGORY_ICON[categoryFor(productType, title)];
}

// ---------------------------------------------------------------------------
//  Clothing/shoes gate — unlike everything above, NOT presentational. This
//  decides whether a captured item is discoverable at all; see
//  `constants/catalog/live/index.ts`, `toEntry()`.
// ---------------------------------------------------------------------------

/**
 * `product_type` strings that land in the 'piece' bucket above (so they'd
 * otherwise pass through as "clothing") but are actually catch-all/junk
 * labels, not a garment — a literal exclude-list because they're exact,
 * known values, not something a regex should be guessing at. `badge`/`badges`
 * are here rather than in the title regex below because "badge" also shows up
 * inside genuine garment names (Percival's "Wool Double Zip Badge Jacket") —
 * the shop's own type for an actual pin badge is a safer signal than the word.
 */
const NON_CLOTHING_TYPES = new Set([
  'specialty',
  'baddest',
  'beauty',
  'badge',
  'badges',
  'books',
  'skateboard > decks',
  'skateboard > wheels',
  'backpatche',
  'woven patche',
]);

/**
 * Non-apparel signals safe to check against a product's full title, not just
 * its type — words with no real collision against genuine garment names.
 */
const NON_CLOTHING_TITLE_RE =
  /\b(makeup|make-up|cosmetic|skincare|perfume|fragrance|cologne|mascaras?|eyeliners?|eyeshadows?|nail\s*polish|lip\s*gloss(es)?|lip\s*balms?|phone\s*cases?|laptop\s*sleeves?|gift\s*cards?|e-?gifts?|posters?|stickers?|vinyl\s*records?|board\s*games?|stationery|notebooks?|home\s*decor|homeware|donations?$)\b/i;

/**
 * Non-apparel nouns that double as fabric/print/style language in real
 * garment names ("Blanket Hoodie", "Candle Light Maxi Dress", "Soft Plush
 * Mules", "Pillow Talk Pyjama Set", "Umbrella Nanny Costume") — trustworthy
 * only against the shop's own `product_type`, never against free-text title.
 */
const NON_CLOTHING_TYPE_RE = /\b(candles?|pillows?|cushions?|throws?|blankets?|mugs?|plush|toys?|puzzles?|umbrellas?)\b/;

/**
 * A shop's own `product_type` for things that aren't worn: music and odds and
 * ends ("General Stuff"), charity donations, gift cards and vouchers, books and magazines,
 * drinkware, home scent, pet things, repairs and care kits, snow goggles and
 * helmets, skates, luggage, laces. Checked against the type only, never the
 * title ("Games Blazer", "Bottle Green" and "Cardigan" stay).
 */
const NOT_WORN_TYPE_RE =
  /\b(general stuff|donations?|gifts?|gift ?cards?|vouchers?|books?|mags?|magazines?|publications?(-\w+)?|drinkware|coolers?|home|homeware|home scent|scents?|greeting|cards?|card holders?|dog|dogs|pets?|repair|garment care|gear|goggles|helmets|skates?|skateboard|luggage|laces|brooch(es)?|pins|hair (brush|claw|clips?)(es|s)?|brush(es)?|cuffs?)\b/;

/**
 * Whether this is a garment or a shoe — the only things the discover feed
 * shows. Accessories (bags, jewellery, belts, hats, sunglasses, hair
 * accessories, scarves, pet items — the existing 'bag' bucket above) and
 * non-apparel listings (beauty, home, gift cards, media, and the handful of
 * literal catch-all `product_type` labels retailers use for uncategorised
 * stock) are excluded. Everything else defaults to "clothing" — true for the
 * overwhelming majority of what these retailers list, the same assumption
 * `categoryFor`'s own PATTERNS fallback already makes.
 */
/**
 * Occult and satanic imagery — Shroo doesn't carry it, whatever the garment
 * (a Baphomet bag, a pentagram tee, a ouija-board dress, a "witchmarked"
 * jumpsuit). Whole words only, so "shell", "Isatana" and "hexagon" are safe.
 */
export const OCCULT_RE =
  /\b(baphomet|pentagrams?|pentacles?|satan|satanic|satanism|satanist|luciferian|lucifer|occult|occultist|ouija|demons?|demonic|daemons?|sigils?|witch|witches|witchy|witchcraft|witchmarked|warlock|tarot|rituals?|ritualistic|grimoire|necronomicon|séance|seance|coven|antichrist|unholy|blasphemy|blasphemous|wicca|wiccan|pagan|voodoo|lilith|hail santa|hail satan|666|inverted cross(es)?|upside[- ]down cross(es)?|devil|devils|devilish|hellfire|hellraiser|hellbound|goat head|sacrificial|summoning|spellcaster|spell ?book)\b/i;

/** Children's sizes — Shroo is grown-up clothing. */
const KIDS_RE = /\b(kids?|junior|juniors|toddlers?|infants?|youth|girls|boys|baby grow|babygrow|mini (crest|owners club))\b/i;

/** Listings that aren't anything you wear: homeware, decor, toys, merch odds and ends, beauty. */
const NOT_WORN_RE =
  /\b(statues?|figurines?|ornaments?|sculptures?|busts?|vases?|tablecloths?|candle ?holders?|incense|plushies|plush toys?|soft toys?|toys?|guitar picks?|grip ?tape|coasters?|key ?rings?|keychains?|lanyards?|enamel pins?|pin badges?|(printed|woven|embroidered|back) ?patch(es)?|backpatch(es)?|pomade|hair dye|hair colour|contact lenses|playing cards|skateboards?|skate decks?|wheels|bearings|ashtrays?|lighters?|trays?|cushions?|rugs?|tapestr(y|ies)|wall art|art prints?|flags?|mugs?|tumblers?|water bottles?|books?|chocolate bars?|gift box(es)?|gift wrap|packing cubes?|gift with purchase|free gift|100% off|tickets?)\b/i;

/** Hats are worn — the one accessory the shop pages carry (see the menu's "hats"). */
const HAT_RE = /\b(hats?|caps?|beanies?|beanys?|berets?|bucket hats?|snapbacks?|trucker)\b/i;

export function isClothingOrShoes(productType: string | undefined, title: string): boolean {
  const all = `${productType ?? ''} ${title}`;
  if (OCCULT_RE.test(all) || KIDS_RE.test(all) || NOT_WORN_RE.test(title)) return false;
  if (HAT_RE.test(title) && !/\b(hat ?box|cap ?sleeve|cap-sleeve|toe cap)\b/i.test(title)) return true;
  const key = productType?.trim().toLowerCase();
  if (key && NON_CLOTHING_TYPES.has(key)) return false;
  if (categoryFor(productType, title) === 'bag') return false;
  if (key && NON_CLOTHING_TYPE_RE.test(key)) return false;
  if (key && NOT_WORN_TYPE_RE.test(key)) return false;
  const haystack = `${key ?? ''} ${title}`.toLowerCase();
  return !NON_CLOTHING_TITLE_RE.test(haystack);
}
