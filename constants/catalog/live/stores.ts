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
  // Independent UK labels added for Shroo's indie niche (Dec 2026). Shown from launch (Sam, 5 Dec 2026); a shop that asks to be removed goes into `REMOVED_STORES`.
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
  { retailerId: 'bound', brand: 'bound', domain: 'wearebound.com', currency: 'GBP', department: 'men' },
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
  // More indie UK shops (5 Dec 2026), Manchester first. Shown from launch like the rest.
  { retailerId: 'steranko', brand: 'Steranko', domain: 'www.steranko.co.uk', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'yards-store', brand: 'Yards Store', domain: 'www.yardsstore.com', currency: 'GBP', department: 'men', city: 'Manchester' },
  { retailerId: 'parasol-store', brand: 'Parasol Store', domain: 'www.parasolstore.co.uk', currency: 'GBP' },
  { retailerId: 'beaumont-organic', brand: 'Beaumont Organic', domain: 'www.beaumontorganic.com', currency: 'GBP', department: 'women', city: 'Manchester' },
  { retailerId: 'the-norah-store', brand: 'The Norah Store', domain: 'thenorahstore.com', currency: 'GBP', department: 'women', city: 'Manchester' },
  { retailerId: 'mcqueen-independent', brand: 'McQueen Independent', domain: 'mcqueenindependent.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'pop-boutique', brand: 'Pop Boutique', domain: 'pop-boutique.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'room-14', brand: 'Room 14 Menswear', domain: 'room14menswear.co.uk', currency: 'GBP', department: 'men' },
  { retailerId: 'this-thing-of-ours', brand: 'This Thing Of Ours', domain: 'thisthingofours.co.uk', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'clints', brand: 'Clints', domain: 'clints.co', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'permanent-orbit', brand: 'Permanent Orbit', domain: 'permanentorbit.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'sylk', brand: 'SYLK', domain: 'sylk-store.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'community-clothing', brand: 'Community Clothing', domain: 'communityclothing.co.uk', currency: 'GBP' },
  { retailerId: '2tall', brand: '2tall.com', domain: 'www.2tall.com', currency: 'GBP', department: 'men' },
  { retailerId: 'blackhorse-lane', brand: 'Blackhorse Lane Ateliers', domain: 'blackhorselane.com', currency: 'GBP' },
  { retailerId: 'collectif', brand: 'Collectif', domain: 'www.collectif.co.uk', currency: 'GBP' },
  { retailerId: 'hell-bunny', brand: 'Hell Bunny', domain: 'www.hellbunny.com', currency: 'GBP' },
  { retailerId: 'monkee-genes', brand: 'Monkee Genes', domain: 'monkeegenes.com', currency: 'GBP' },
  { retailerId: 'sister-jane', brand: 'Sister Jane', domain: 'www.sisterjane.com', currency: 'GBP', department: 'women' },
  { retailerId: 'howies', brand: 'howies', domain: 'www.howies.co.uk', currency: 'GBP' },
  { retailerId: 'komodo', brand: 'Komodo', domain: 'www.komodo.co.uk', currency: 'GBP' },
  { retailerId: 'run-and-fly', brand: 'Run & Fly', domain: 'www.runandfly.co.uk', currency: 'GBP' },
  { retailerId: 'silverstick', brand: 'Silverstick', domain: 'www.silverstick.co.uk', currency: 'GBP' },
  // More Greater Manchester shops (16 Dec 2026), checked on each shop's own site: Shopify, prices in pounds.
  { retailerId: 'vintage-folk', brand: 'Vintage Folk', domain: 'www.vintage-folk.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'drama-call', brand: 'Drama Call', domain: 'dramacall.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'uskees', brand: 'Uskees', domain: 'uskees.com', currency: 'GBP' },
  { retailerId: 'love-lucy', brand: 'Love Lucy', domain: 'www.lovelucyboutique.co.uk', currency: 'GBP', department: 'women', city: 'Manchester' },
  { retailerId: 'retro-rehab', brand: 'Retro Rehab', domain: 'retro-rehab.co.uk', currency: 'GBP', department: 'women' },
  { retailerId: 'boda-skins', brand: 'Boda Skins', domain: 'www.bodaskins.com', currency: 'GBP' },
  { retailerId: 'the-dolls-house', brand: 'The Dolls House', domain: 'www.thedollshousefashion.com', currency: 'GBP', department: 'women', city: 'Manchester' },
  // Greater Manchester round 3 (18 Dec 2026), checked on each shop's own site: Shopify, prices in pounds.
  { retailerId: 'wawwa', brand: 'WAWWA', domain: 'wawwaclothing.com', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'beg-steal-borrow', brand: 'Beg, Steal & Borrow', domain: 'www.begstealborrow.co.uk', currency: 'GBP', city: 'Manchester' },
  { retailerId: 'evie-joynes', brand: 'Evie Joynes', domain: 'eviejoynes.com', currency: 'GBP', department: 'women' },
  { retailerId: 'deidei', brand: 'Deidei', domain: 'www.deidei.co.uk', currency: 'GBP', department: 'women', city: 'Manchester' },
];

/**
 * The shops Shroo actually shows: only storefronts that price in pounds,
 * minus shops still in `AWAITING_OK`.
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
 * Shops on file but not shown yet, each with what it's waiting on. Empty
 * since 5 Dec 2026: Sam chose to show every lined-up indie shop at launch
 * rather than wait for each one's yes. Add a line to hold a shop back.
 */
export const AWAITING_OK: Record<string, string> = {
  bound: 'Its shop blocks automated reads (HTTP 403, 5 Dec 2026), so Shroo can\'t load its products',
  komodo: 'Its shop blocks automated reads (HTTP 403, 5 Dec 2026), so Shroo can\'t load its products',
  'universal-works': 'Its shop blocks the live price check (HTTP 502, 9 Dec 2026), so every piece showed "price not confirmed"',
};

export const SHOPIFY_STORES: ShopifyStore[] = ALL_SHOPIFY_STORES.filter(
  (s) => s.currency === 'GBP' && !REMOVED_STORES.has(s.retailerId) && !(s.retailerId in AWAITING_OK),
);
