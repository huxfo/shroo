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
  'lucy-and-yak': { blurb: 'Colourful, size-inclusive dungarees and casualwear in organic cotton, from an independent, employee-owned label.' },
  'lazy-oaf': { city: 'London', blurb: 'Playful London label known for bold graphics and prints.' },
  'damson-madder': { city: 'London', blurb: 'Independent London womenswear label: prints, knitwear and denim.' },
  'nobodys-child': { city: 'London', blurb: 'London womenswear label focused on dresses and more responsible materials.' },
  'never-fully-dressed': { city: 'London', blurb: 'London womenswear label known for bold prints.' },
  thought: { city: 'London', blurb: 'Clothing in natural and recycled fibres, for women and men.' },
  rokit: { city: 'London', blurb: 'UK vintage shop selling one-off pieces.' },
  'wax-london': { city: 'London', blurb: 'British menswear label making considered, everyday clothes.' },
  'oliver-spencer': { city: 'London', blurb: 'British menswear label, founded in London.' },
  'universal-works': { city: 'Nottingham', blurb: 'Menswear label from Nottingham, inspired by workwear.' },
  folk: { city: 'London', blurb: 'Independent London label for menswear and womenswear.' },
  albam: { city: 'Nottingham', blurb: 'British menswear label making well-made everyday clothes.' },
  finisterre: { city: 'Cornwall', blurb: 'Cornish label making surf and outdoor clothing.' },
  'sugarhill-brighton': { city: 'Brighton', blurb: 'Independent womenswear label from Brighton, known for its prints.' },
  'soot-and-ty': { city: 'London', blurb: 'Independent unisex label from London.' },
  'stuart-trevor': { blurb: 'Menswear and womenswear streetwear label with a sustainable focus.' },
  bound: { blurb: 'Independent menswear label with its own cut-and-sew designs.' },
  'second-stories': { blurb: 'Womenswear made from deadstock fabrics.' },
  'busby-and-fox': { blurb: 'Independent womenswear label.' },
  'aym-studio': { blurb: 'Womenswear designed and handmade in the UK.' },
  peregrine: { city: 'Macclesfield', blurb: 'British clothing label making knitwear and jackets in England.' },
  'bee-inspired': { blurb: 'UK streetwear label.' },
  baukjen: { city: 'London', blurb: 'London womenswear label focused on more sustainable materials.' },
  aspiga: { blurb: 'Responsible womenswear label.' },
  maebe: { blurb: 'British label making elevated everyday essentials.' },
  'jaded-london': { city: 'London', blurb: 'London streetwear label for menswear and womenswear.' },
  'hudson-shoes': { city: 'London', blurb: 'Independent, family-owned shoe brand from East London.' },
  drakes: { city: 'London', blurb: 'London maker of ties, shirts and everyday menswear.' },
};

export function profileFor(id: string): ShopProfile {
  return SHOP_PROFILES[id] ?? { blurb: 'An independent UK shop.' };
}
