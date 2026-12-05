/**
 * A few words about each shop, for the shop directory (`/shops`) and each
 * shop's own page (`/shops/<id>`). Facts only: where the shop is from and
 * what it sells. Each shop is invited to send its own two lines and a photo,
 * which replace these.
 */
export type ShopProfile = {
  /** Where the shop or label is based, when we know it. */
  city?: string;
  /** One or two plain sentences. */
  blurb: string;
};

export const SHOP_PROFILES: Record<string, ShopProfile> = {
  'oi-polloi': {
    city: 'Manchester',
    blurb: 'Menswear shop in Manchester’s Northern Quarter, stocking clothing, footwear and accessories from independent and heritage labels.',
  },
  represent: { city: 'Manchester', blurb: 'Streetwear label founded in Manchester by brothers George and Michael Heaton.' },
  'private-white-vc': { city: 'Manchester', blurb: 'Menswear made in its own factory in Greater Manchester.' },
  percival: { city: 'London', blurb: 'Menswear label from London, known for its knitwear, shirts and jackets.' },
  jigsaw: { city: 'London', blurb: 'British fashion label, founded in London in 1970.' },
  rollersnakes: { city: 'Derby', blurb: 'Independent skate shop from Derby, selling skate clothing, shoes and hardware.' },
  killstar: { blurb: 'Gothic and alternative clothing label, from dresses and knitwear to outerwear.' },
  disturbia: { blurb: 'Alternative label mixing occult, punk and romance in clothes and accessories.' },
  'kates-clothing': { blurb: 'Goth and alternative fashion shop, selling since 2004.' },
  'punk-rock-shop': { blurb: 'Band tees, punk and alternative clothing and merch.' },
};

export function profileFor(id: string): ShopProfile {
  return SHOP_PROFILES[id] ?? { blurb: 'An independent UK shop.' };
}
