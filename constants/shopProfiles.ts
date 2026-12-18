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
  /** What the shop is, above its name. "independent" unless said otherwise (Jigsaw is a chain). */
  label?: string;
};

export const SHOP_PROFILES: Record<string, ShopProfile> = {
  'oi-polloi': {
    city: 'Manchester',
    blurb: 'Menswear shop in Manchester’s Northern Quarter, stocking clothing, footwear and accessories from independent and heritage labels.',
  },
  represent: { city: 'Manchester', blurb: 'Streetwear label founded in Manchester by brothers George and Michael Heaton.' },
  'private-white-vc': { city: 'Manchester', blurb: 'Menswear made in its own factory in Greater Manchester.' },
  percival: { city: 'London', blurb: 'Menswear label from London, known for its knitwear, shirts and jackets.' },
  jigsaw: { city: 'London', label: 'UK label', blurb: 'British fashion label, founded in London in 1970.' },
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
  bound: { city: 'Manchester', blurb: 'Independent menswear label from Manchester with its own cut-and-sew designs.' },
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
  'steranko': { city: 'Manchester', blurb: 'Independent shop in West Didsbury for over 30 years, mixing heritage and modern menswear and womenswear.' },
  'yards-store': { city: 'Manchester', blurb: 'Outdoor-leaning menswear shop on Old Bank Street in Manchester city centre.' },
  'parasol-store': { city: 'Altrincham', blurb: 'Independent shop in Altrincham for clothing and lifestyle pieces.' },
  'beaumont-organic': { city: 'Manchester', blurb: 'Own-label sustainable womenswear from Manchester’s Northern Quarter.' },
  'the-norah-store': { city: 'Manchester', blurb: 'Curated womenswear and lifestyle shop in Ancoats, Manchester.' },
  'mcqueen-independent': { city: 'Manchester', blurb: 'Chorlton boutique since 1994, known for Scandi dresses and bold prints.' },
  'pop-boutique': { city: 'Manchester', blurb: 'Vintage and retro clothing from the Northern Quarter, Manchester.' },
  'room-14': { city: 'Uppermill', blurb: 'Independent menswear shop in Uppermill, Saddleworth.' },
  'this-thing-of-ours': { city: 'Manchester', blurb: 'Doorbell-entry shop in Manchester city centre for technical and outdoor labels.' },
  'clints': { city: 'Manchester', blurb: 'Manchester-born streetwear label.' },
  'permanent-orbit': { city: 'Manchester', blurb: 'Unisex vintage shop in Manchester: Americana, denim and workwear.' },
  'sylk': { city: 'Manchester', blurb: 'Curated designer vintage from Manchester.' },
  'community-clothing': { city: 'Blackburn', blurb: 'UK-made everyday clothes, made in Lancashire factories.' },
  '2tall': { city: 'Aberdeen', blurb: 'Menswear for tall men, from extra-long jeans to tops.' },
  'blackhorse-lane': { city: 'London', blurb: 'London-made selvedge jeans and workwear.' },
  'collectif': { city: 'London', blurb: 'Vintage-inspired clothing label.' },
  'hell-bunny': { blurb: 'Retro and alternative clothing label.' },
  'monkee-genes': { blurb: 'Independent UK denim label.' },
  'sister-jane': { city: 'London', blurb: 'London womenswear label known for its prints and embellishment.' },
  'howies': { city: 'Cardigan', blurb: 'Welsh clothing company making outdoor and everyday clothes.' },
  'komodo': { city: 'London', blurb: 'Long-running sustainable clothing label.' },
  'run-and-fly': { blurb: 'Independent UK label for vintage-inspired clothing.' },
  'silverstick': { blurb: 'Organic cotton surf and outdoor clothing.' },
  'vintage-folk': { city: 'Manchester', blurb: 'Vintage warehouse on Piccadilly Trading Estate, Manchester: 80s, 90s and Y2K streetwear, workwear and denim.' },
  'drama-call': { city: 'Manchester', blurb: 'Manchester streetwear label with a flagship shop on Tib Street.' },
  'uskees': { city: 'Manchester', blurb: 'Manchester label making workwear-inspired overshirts, tees and trousers to last.' },
  'love-lucy': { city: 'Manchester', blurb: 'Womenswear boutique on Beech Road, Chorlton.' },
  'retro-rehab': { city: 'Bolton', blurb: 'Long-running Manchester vintage boutique, now online from Bolton: reworked and vintage womenswear.' },
  'boda-skins': { city: 'Salford', blurb: 'Leather jackets and shearlings, designed in Salford.' },
  'the-dolls-house': { city: 'Manchester', blurb: 'Handmade occasion and evening wear from Bridge Street, Manchester.' },
  wawwa: { city: 'Manchester', blurb: 'Vegan, organic and recycled clothing made at its own micro factory in Ancoats, with a shop on Tib Street.' },
  'beg-steal-borrow': { city: 'Manchester', blurb: 'Secondhand and thrift clothing from a sustainable swap shop in Withington.' },
  'evie-joynes': { city: 'Stockport', blurb: 'Tops, skirts and shorts handmade to order in a Stockport studio.' },
  deidei: { city: 'Manchester', blurb: 'Small-run vegan womenswear from Manchester.' },
  drakes: { city: 'London', blurb: 'London maker of ties, shirts and everyday menswear.' },
};

export function profileFor(id: string): ShopProfile {
  return SHOP_PROFILES[id] ?? { blurb: 'An independent UK shop.' };
}
