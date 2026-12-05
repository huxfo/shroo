/**
 * The shops Shroo reads — one entry per Shopify storefront. Plain data with
 * no imports, shared by the app (`./shopify.ts` re-exports it) and the
 * catalogue server (`server/`), so both always agree on the list.
 */

export type ShopifyStore = {
  /** Matches `Retailer.id` in `constants/retailers.ts` and `storeId` on a Product. */
  retailerId: string;
  /** The `brand` string on a Product — how the snapshot labels the same shop. */
  brand: string;
  domain: string;
  /** Fallback until `meta.json` confirms it. */
  currency: string;
  /**
   * The shop's English storefront path, for shops whose default language
   * isn't English (Sixth June is French; `/en` is its English catalogue —
   * same products, same ids, English titles and descriptions). Shroo is
   * English throughout, so every page URL and live read goes through it.
   */
  locale?: string;
  /**
   * Set only for a shop that sells a single department — a fact about the
   * shop, not a guess about an item: its products count as that department
   * when they carry no tag of their own. Mixed shops leave it unset, and
   * their untagged products stay untagged.
   */
  department?: 'women' | 'men';
  /** Where the shop is from, when that's part of its story (Manchester labels are featured). */
  city?: 'Manchester';
};

/** `https://domain` plus the shop's English path, if it has one. */
export function storeBase(store: Pick<ShopifyStore, 'domain' | 'locale'>): string {
  return `https://${store.domain}${store.locale ?? ''}`;
}

/**
 * Every shop Shroo has ever read, including ones whose storefront isn't in
 * pounds. Kept for reference and for re-enabling a shop once a UK storefront
 * (a shop that prices in GBP and ships from/to the UK at UK prices) is found.
 * Nothing user-facing reads this list directly: use `SHOPIFY_STORES`.
 */
export const ALL_SHOPIFY_STORES: ShopifyStore[] = [
  { retailerId: 'princess-polly', brand: 'Princess Polly', domain: 'us.princesspolly.com', currency: 'USD', department: 'women' },
  { retailerId: 'edikted', brand: 'Edikted', domain: 'edikted.com', currency: 'USD', department: 'women' },
  { retailerId: 'white-fox', brand: 'White Fox', domain: 'whitefoxboutique.com', currency: 'USD', department: 'women' },
  { retailerId: 'motel-rocks', brand: 'Motel Rocks', domain: 'www.motelrocks.com', currency: 'GBP', department: 'women' },
  { retailerId: 'oh-polly', brand: 'Oh Polly', domain: 'www.ohpolly.com', currency: 'GBP', department: 'women' },
  { retailerId: 'jigsaw', brand: 'Jigsaw', domain: 'www.jigsaw-online.com', currency: 'GBP' },
  { retailerId: 'sabo-skirt', brand: 'Sabo Skirt', domain: 'saboskirt.com', currency: 'AUD', department: 'women' },
  { retailerId: 'tiger-mist', brand: 'Tiger Mist', domain: 'au.tigermist.com', currency: 'AUD', department: 'women' },
  { retailerId: 'peppermayo', brand: 'Peppermayo', domain: 'peppermayo.com', currency: 'AUD', department: 'women' },
  { retailerId: 'public-desire', brand: 'Public Desire', domain: 'www.publicdesire.com', currency: 'GBP' },
  { retailerId: 'femme-luxe', brand: 'Femme Luxe', domain: 'femmeluxe.co.uk', currency: 'GBP', department: 'women' },
  { retailerId: 'lounge', brand: 'Lounge', domain: 'lounge.com', currency: 'GBP', department: 'women' },
  { retailerId: 'missy-empire', brand: 'Missy Empire', domain: 'missyempire.com', currency: 'GBP', department: 'women', city: 'Manchester' },
  { retailerId: 'rebellious-fashion', brand: 'Rebellious Fashion', domain: 'rebelliousfashion.com', currency: 'GBP', department: 'women' },
  { retailerId: 'beginning-boutique', brand: 'Beginning Boutique', domain: 'www.beginningboutique.com.au', currency: 'AUD', department: 'women' },
  { retailerId: 'true-classic', brand: 'True Classic', domain: 'www.trueclassictees.com', currency: 'USD', department: 'men' },
  { retailerId: 'taylor-stitch', brand: 'Taylor Stitch', domain: 'www.taylorstitch.com', currency: 'USD', department: 'men' },
  { retailerId: 'percival', brand: 'Percival', domain: 'www.percivalclo.com', currency: 'GBP', department: 'men' },
  { retailerId: 'sixth-june', brand: 'Sixth June', domain: 'www.sixthjune.com', currency: 'EUR', locale: '/en' },
  { retailerId: 'mack-weldon', brand: 'Mack Weldon', domain: 'mackweldon.com', currency: 'USD', department: 'men' },
  { retailerId: 'killstar', brand: 'Killstar', domain: 'www.killstar.com', currency: 'GBP' },
  { retailerId: 'dolls-kill', brand: 'Dolls Kill', domain: 'www.dollskill.com', currency: 'USD' },
  { retailerId: 'disturbia', brand: 'Disturbia', domain: 'www.disturbia.co.uk', currency: 'GBP' },
  { retailerId: 'kates-clothing', brand: "Kate's Clothing", domain: 'www.katesclothing.co.uk', currency: 'GBP' },
  { retailerId: 'punk-rock-shop', brand: 'Punk Rock Shop', domain: 'punkrockshop.co.uk', currency: 'GBP' },
  { retailerId: 'rollersnakes', brand: 'RollerSnakes', domain: 'rollersnakes.co.uk', currency: 'GBP' },
  // Manchester labels.
  { retailerId: 'represent', brand: 'Represent', domain: 'representclo.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'private-white-vc', brand: 'Private White V.C.', domain: 'www.privatewhitevc.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'oi-polloi', brand: 'Oi Polloi', domain: 'www.oipolloi.com', currency: 'GBP', city: 'Manchester' },
  // Independent UK labels lined up for Shroo's indie niche (Dec 2026); hidden until `AWAITING_OK` clears them.
  { retailerId: 'lucy-and-yak', brand: 'Lucy & Yak', domain: 'lucyandyak.com', currency: 'GBP' },
  { retailerId: 'lazy-oaf', brand: 'Lazy Oaf', domain: 'www.lazyoaf.com', currency: 'GBP' },
  { retailerId: 'damson-madder', brand: 'Damson Madder', domain: 'damsonmadder.com', currency: 'GBP', department: 'women' },
  { retailerId: 'nobodys-child', brand: 'Nobody\'s Child', domain: 'www.nobodyschild.com', currency: 'GBP', department: 'women' },
  { retailerId: 'never-fully-dressed', brand: 'Never Fully Dressed', domain: 'www.neverfullydressed.com', currency: 'GBP', department: 'women' },
  { retailerId: 'thought', brand: 'Thought', domain: 'www.wearethought.com', currency: 'GBP' },
  { retailerId: 'rokit', brand: 'Rokit', domain: 'www.rokit.co.uk', currency: 'GBP' },
  { retailerId: 'wax-london', brand: 'Wax London', domain: 'www.waxlondon.com', currency: 'GBP' },
  { retailerId: 'oliver-spencer', brand: 'Oliver Spencer', domain: 'www.oliverspencer.co.uk', currency: 'GBP', department: 'men' },
  { retailerId: 'universal-works', brand: 'Universal Works', domain: 'www.universalworks.co.uk', currency: 'GBP' },
  { retailerId: 'folk', brand: 'Folk', domain: 'www.folkclothing.com', currency: 'GBP' },
  { retailerId: 'albam', brand: 'Albam', domain: 'albamclothing.com', currency: 'GBP', department: 'men' },
  { retailerId: 'finisterre', brand: 'Finisterre', domain: 'finisterre.com', currency: 'GBP' },
  // Indie UK labels with open Awin programmes (checked 4 Dec 2026).
  { retailerId: 'sugarhill-brighton', brand: 'Sugarhill Brighton', domain: 'www.sugarhillbrighton.com', currency: 'GBP', department: 'women' },
  { retailerId: 'soot-and-ty', brand: 'Soot and Ty', domain: 'www.sootandty.com', currency: 'GBP' },
  { retailerId: 'stuart-trevor', brand: 'Stuart Trevor', domain: 'stuarttrevor.com', currency: 'GBP' },
  { retailerId: 'bound', brand: 'bound', domain: 'wearebound.co.uk', currency: 'GBP', department: 'men' },
  { retailerId: 'second-stories', brand: 'Second Stories', domain: 'secondstories.co.uk', currency: 'GBP', department: 'women' },
  { retailerId: 'busby-and-fox', brand: 'Busby & Fox', domain: 'www.busbyandfox.com', currency: 'GBP', department: 'women' },
  { retailerId: 'aym-studio', brand: 'AYM Studio', domain: 'www.aym-studio.com', currency: 'GBP', department: 'women' },
  { retailerId: 'peregrine', brand: 'Peregrine Clothing', domain: 'www.peregrineclothing.co.uk', currency: 'GBP' },
  { retailerId: 'bee-inspired', brand: 'Bee Inspired', domain: 'beeinspiredclothing.com', currency: 'GBP' },
  { retailerId: 'baukjen', brand: 'Baukjen', domain: 'www.baukjen.com', currency: 'GBP', department: 'women' },
  { retailerId: 'aspiga', brand: 'Aspiga', domain: 'www.aspiga.com', currency: 'GBP', department: 'women' },
  { retailerId: 'maebe', brand: 'Maebe', domain: 'maebe.co.uk', currency: 'GBP' },
  { retailerId: 'jaded-london', brand: 'Jaded London', domain: 'www.jadedldn.com', currency: 'GBP' },
  { retailerId: 'hudson-shoes', brand: 'Hudson Shoes', domain: 'hudsonshoes.com', currency: 'GBP' },
  { retailerId: 'drakes', brand: 'Drake\'s', domain: 'www.drakes.com', currency: 'GBP', department: 'men' },
];

/**
 * The shops Shroo actually shows: only storefronts that price in pounds,
 * minus `REMOVED_STORES` and shops still in `AWAITING_OK`.
 *
 * US, Australian and EU storefronts were removed from the feed (Dec 2026):
 * converting a US clearance price to pounds and labelling it "price checked"
 * misled UK shoppers, who would see a different price plus overseas shipping,
 * duties and returns at the shop (CMA pricing rules; affiliate reviewers check
 * this too). To bring one back, point its entry at the shop's UK storefront
 * with `currency: 'GBP'` — never re-enable a converted price.
 */
/**
 * Fast-fashion and big online shops taken off Shroo (Dec 2026, Sam's call):
 * Shroo is independent UK shops, and the catalogue has to say so on its own.
 * Jigsaw stays as a premium UK label. Kept on file in `ALL_SHOPIFY_STORES`;
 * delete an id here to bring a shop back.
 */
export const REMOVED_STORES = new Set<string>([
  'femme-luxe',
  'lounge',
  'missy-empire',
  'rebellious-fashion',
  'oh-polly',
  'motel-rocks',
  'public-desire',
]);

/**
 * Indie shops lined up but not shown yet, each with what it's waiting on.
 * Shroo shows a shop's products only with its permission, or once its
 * affiliate programme (whose product feed comes licensed) approves Shroo.
 * Delete a line to switch the shop on, then add its domain to the CSP
 * `connect-src` in `public/_headers` and re-run `captureShops`.
 */
export const AWAITING_OK: Record<string, string> = {
  'lucy-and-yak': 'Your permission (Sovrn pays 1-9%)',
  'lazy-oaf': 'Your permission',
  'damson-madder': 'Your permission',
  'nobodys-child': 'Your permission',
  'never-fully-dressed': 'Awin approval (programme 21908)',
  'thought': 'Rakuten approval (MID 39253)',
  'rokit': 'Your permission (Affiliate Future pays up to 7%)',
  'wax-london': 'Awin approval (programme 31261); also on Sovrn',
  'oliver-spencer': 'Your permission (Sovrn pays 7%)',
  'universal-works': 'Your permission',
  'folk': 'Your permission',
  'albam': 'Your permission',
  'finisterre': 'Your permission',
  'sugarhill-brighton': 'Awin approval (programme 77924)',
  'soot-and-ty': 'Awin approval (programme 22323)',
  'stuart-trevor': 'Awin approval (programme 112972)',
  'bound': 'Awin approval (programme 22626)',
  'second-stories': 'Awin approval (programme 114506)',
  'busby-and-fox': 'Awin approval (programme 99149)',
  'aym-studio': 'Awin approval (programme 73153)',
  'peregrine': 'Awin approval (programme 80262)',
  'bee-inspired': 'Awin approval (programme 126701)',
  'baukjen': 'Awin approval (programme 117651)',
  'aspiga': 'Awin approval (programme 30353)',
  'maebe': 'Awin approval (programme 125114)',
  'jaded-london': 'Awin approval (programme 35137)',
  'hudson-shoes': 'Awin approval (programme 125558)',
  'drakes': 'Awin approval (programme 16843)',
};

export const SHOPIFY_STORES: ShopifyStore[] = ALL_SHOPIFY_STORES.filter(
  (s) => s.currency === 'GBP' && !REMOVED_STORES.has(s.retailerId) && !(s.retailerId in AWAITING_OK),
);
