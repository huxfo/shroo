/**
 * One line on each shop's returns, shown only on that shop's own page
 * (`/shops/<id>`). Each line says only what the shop's own policy page says,
 * and `source` links to that page. Where a policy was unclear or couldn't be
 * read, the shop has no entry and its page shows nothing.
 *
 * Read from each shop's site on 13 Dec 2026. Shops change these, so re-check
 * a line whenever a shop tells us it's out of date.
 */
export type ShopReturns = {
  /** Shown after "returns:". Lowercase, short. */
  line: string;
  /** The shop's own returns or refund policy page. */
  source: string;
};

export const RETURNS_CHECKED = '13 Dec 2026';

export const SHOP_RETURNS: Record<string, ShopReturns> = {
  'oi-polloi': { line: '14 days for a refund, you pay return postage', source: 'https://www.oipolloi.com/policies/refund-policy' },
  percival: { line: '21 days from dispatch', source: 'https://www.percivalclo.com/policies/refund-policy' },
  jigsaw: { line: '28 days (14 on sale items)', source: 'https://www.jigsaw-online.com/policies/refund-policy' },
  killstar: { line: '14 days to register a return, you pay return postage', source: 'https://www.killstar.com/pages/delivery-returns' },
  disturbia: { line: '30 days from dispatch, you pay return postage', source: 'https://www.disturbia.co.uk/policies/refund-policy' },
  'kates-clothing': { line: '30 days', source: 'https://www.katesclothing.co.uk/policies/refund-policy' },
  'punk-rock-shop': { line: '28 days', source: 'https://punkrockshop.co.uk/policies/refund-policy' },
  rollersnakes: { line: '30 days, you pay return postage', source: 'https://rollersnakes.co.uk/policies/refund-policy' },
  represent: { line: '14 days', source: 'https://representclo.com/policies/refund-policy' },
  'private-white-vc': { line: '28 days', source: 'https://www.privatewhitevc.com/policies/refund-policy' },
  'lucy-and-yak': { line: '30 days, £4.95 by post or free at their UK shops', source: 'https://lucyandyak.com/pages/returns' },
  'lazy-oaf': { line: '28 days (14 on sale items), you pay return postage', source: 'https://www.lazyoaf.com/policies/refund-policy' },
  'damson-madder': { line: '28 days (14 on sale items), £3.50 UK return label', source: 'https://damsonmadder.com/policies/refund-policy' },
  'nobodys-child': { line: '30 days (14 on sale items), £4 returns fee', source: 'https://www.nobodyschild.com/pages/returns' },
  'never-fully-dressed': { line: '28 days, £3.99 return fee', source: 'https://www.neverfullydressed.com/pages/returns' },
  thought: { line: '30 days, you pay return postage', source: 'https://thoughtsocks.com/pages/returns' },
  rokit: { line: '30 days, you pay return postage', source: 'https://www.rokit.co.uk/policies/refund-policy' },
  'wax-london': { line: '30 days, free in the UK', source: 'https://www.waxlondon.com/policies/refund-policy' },
  'oliver-spencer': { line: '14 days, free in the UK', source: 'https://oliverspencer.co.uk/pages/delivery-and-returns' },
  folk: { line: '28 days, you pay return postage', source: 'https://www.folkclothing.com/pages/returns' },
  albam: { line: '28 days, you pay return postage', source: 'https://albamclothing.com/policies/refund-policy' },
  finisterre: { line: '14 days, £1.95 by post or free at their UK shops', source: 'https://finisterre.com/policies/refund-policy' },
  'sugarhill-brighton': { line: '28 days, free in the UK', source: 'https://www.sugarhillbrighton.com/policies/refund-policy' },
  'soot-and-ty': { line: '14 days, you pay return postage', source: 'https://www.sootandty.com/policies/refund-policy' },
  'stuart-trevor': { line: '14 days, you pay return postage', source: 'https://stuarttrevor.com/policies/refund-policy' },
  bound: { line: '14 days for a refund, 30 for an exchange or credit', source: 'https://wearebound.com/policies/refund-policy' },
  'second-stories': { line: '14 days, you pay return postage', source: 'https://secondstories.co.uk/policies/refund-policy' },
  'busby-and-fox': { line: '28 days, free by Royal Mail', source: 'https://www.busbyandfox.com/policies/refund-policy' },
  'aym-studio': { line: '30 days, you pay return postage', source: 'https://www.aym-studio.com/policies/refund-policy' },
  peregrine: { line: '21 days from ordering (14 on sale items), £3.50 UK return label', source: 'https://www.peregrineclothing.co.uk/policies/refund-policy' },
  'bee-inspired': { line: '21 days, £4.95 UK return postage', source: 'https://beeinspiredclothing.com/policies/refund-policy' },
  baukjen: { line: '21 days (14 on sale items)', source: 'https://www.baukjen.com/policies/refund-policy' },
  aspiga: { line: '14 days', source: 'https://www.aspiga.com/policies/refund-policy' },
  maebe: { line: '14 days to ask, £4 return label', source: 'https://maebe.co.uk/policies/refund-policy' },
  'jaded-london': { line: '30 days, free by InPost locker', source: 'https://www.jadedldn.com/policies/refund-policy' },
  'hudson-shoes': { line: '30 days, free in the UK on full-price pairs', source: 'https://hudsonshoes.com/policies/refund-policy' },
  drakes: { line: '14 days, £7.95 UK return postage', source: 'https://www.drakes.com/pages/returns' },
  steranko: { line: '14 days, you pay return postage', source: 'https://www.steranko.co.uk/policies/refund-policy' },
  'yards-store': { line: '14 days, you pay return postage', source: 'https://www.yardsstore.com/policies/refund-policy' },
  'parasol-store': { line: '14 days for a refund, 28 for a credit note', source: 'https://www.parasolstore.co.uk/policies/refund-policy' },
  'beaumont-organic': { line: '14 days, you pay return postage', source: 'https://www.beaumontorganic.com/policies/refund-policy' },
  'the-norah-store': { line: '14 days, £8 fee on clothing and shoes', source: 'https://thenorahstore.com/policies/refund-policy' },
  'mcqueen-independent': { line: '14 days, you pay return postage', source: 'https://mcqueenindependent.com/policies/refund-policy' },
  'room-14': { line: '14 days, you pay return postage', source: 'https://room14menswear.co.uk/policies/refund-policy' },
  'this-thing-of-ours': { line: '14 days, you pay return postage', source: 'https://thisthingofours.co.uk/policies/refund-policy' },
  clints: { line: '14 days, exchange or credit only', source: 'https://clints.co/policies/refund-policy' },
  'permanent-orbit': { line: '14 days from buying, to arrive back with them', source: 'https://permanentorbit.com/pages/shipping-returns' },
  sylk: { line: '14 days, £3.95 returns fee', source: 'https://sylk-store.com/policies/refund-policy' },
  'community-clothing': { line: '14 days, you pay return postage', source: 'https://communityclothing.co.uk/policies/refund-policy' },
  '2tall': { line: 'free tracked returns in the UK', source: 'https://www.2tall.com/policies/refund-policy' },
  collectif: { line: '28 days, you pay return postage', source: 'https://www.collectiflondon.com/pages/return-policy' },
  'hell-bunny': { line: '30 days, you pay return postage', source: 'https://www.hellbunny.com/pages/faqs-returns' },
  'monkee-genes': { line: '45 days', source: 'https://monkeegenes.com/policies/refund-policy' },
  'sister-jane': { line: '14 days, £5 return label', source: 'https://www.sisterjane.com/policies/refund-policy' },
  howies: { line: '90 days (not sale items), free by freepost', source: 'https://www.howies.co.uk/policies/refund-policy' },
  'run-and-fly': { line: '60 days, free through their returns portal', source: 'https://www.runandfly.co.uk/policies/refund-policy' },
  silverstick: { line: 'free in the UK (not sale items)', source: 'https://www.silverstick.co.uk/policies/refund-policy' },
  // Read 16 Dec 2026. Uskees has no entry: its policy page only links elsewhere.
  'vintage-folk': { line: '14 days, £4 return postage in the UK', source: 'https://www.vintage-folk.com/policies/refund-policy' },
  'drama-call': { line: 'no returns unless the shop made a mistake', source: 'https://dramacall.com/policies/refund-policy' },
  'love-lucy': { line: '14 days, you pay return postage', source: 'https://www.lovelucyboutique.co.uk/policies/refund-policy' },
  'retro-rehab': { line: '14 days, you pay return postage (not jewellery)', source: 'https://retro-rehab.co.uk/policies/refund-policy' },
  'boda-skins': { line: '14 days for a refund, 30 for an exchange (not bespoke jackets)', source: 'https://www.bodaskins.com/policies/refund-policy' },
  'the-dolls-house': { line: '14 days, you pay return postage (not sale items)', source: 'https://www.thedollshousefashion.com/policies/refund-policy' },
  // Read 18 Dec 2026. Beg, Steal & Borrow and Deidei have no entry: one page couldn't be read, the other is a generic template.
  wawwa: { line: '30 days, you pay return postage (not sale items)', source: 'https://wawwaclothing.com/policies/refund-policy' },
  'evie-joynes': { line: '14 days, contact the shop first (not customised pieces)', source: 'https://eviejoynes.com/policies/refund-policy' },
};

export function returnsFor(id: string): ShopReturns | undefined {
  return SHOP_RETURNS[id];
}
