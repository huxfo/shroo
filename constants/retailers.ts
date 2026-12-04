import type { Retailer } from '@/constants/catalog/types';

/**
 * The real shops behind the demo catalogue. This is plain data — screens read it
 * through the catalog boundary (`getRetailer` / `listRetailers`), not from here
 * directly. `id` matches the `storeId` on curated products.
 */

const enc = encodeURIComponent;

export const RETAILERS: Retailer[] = [
  {
    id: 'princess-polly',
    name: 'Princess Polly',
    home: 'https://us.princesspolly.com',
    search: (q) => `https://us.princesspolly.com/search?q=${enc(q)}`,
  },
  {
    id: 'edikted',
    name: 'Edikted',
    home: 'https://edikted.com',
    search: (q) => `https://edikted.com/search?q=${enc(q)}`,
  },
  {
    id: 'white-fox',
    name: 'White Fox',
    home: 'https://whitefoxboutique.com',
    search: (q) => `https://whitefoxboutique.com/search?q=${enc(q)}`,
  },
  {
    id: 'motel-rocks',
    name: 'Motel Rocks',
    home: 'https://www.motelrocks.com',
    search: (q) => `https://www.motelrocks.com/search?q=${enc(q)}`,
  },
  {
    id: 'oh-polly',
    name: 'Oh Polly',
    home: 'https://www.ohpolly.com',
    search: (q) => `https://www.ohpolly.com/search?q=${enc(q)}`,
  },
  {
    id: 'jigsaw',
    name: 'Jigsaw',
    home: 'https://www.jigsaw-online.com',
    search: (q) => `https://www.jigsaw-online.com/search?q=${enc(q)}`,
  },
  {
    id: 'sabo-skirt',
    name: 'Sabo Skirt',
    home: 'https://saboskirt.com',
    search: (q) => `https://saboskirt.com/search?q=${enc(q)}`,
  },
  {
    id: 'tiger-mist',
    name: 'Tiger Mist',
    home: 'https://au.tigermist.com',
    search: (q) => `https://au.tigermist.com/search?q=${enc(q)}`,
  },
  {
    id: 'peppermayo',
    name: 'Peppermayo',
    home: 'https://peppermayo.com',
    search: (q) => `https://peppermayo.com/search?q=${enc(q)}`,
  },
  {
    id: 'public-desire',
    name: 'Public Desire',
    home: 'https://www.publicdesire.com',
    search: (q) => `https://www.publicdesire.com/search?q=${enc(q)}`,
  },
  {
    id: 'femme-luxe',
    name: 'Femme Luxe',
    home: 'https://femmeluxe.co.uk',
    search: (q) => `https://femmeluxe.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'lounge',
    name: 'Lounge',
    home: 'https://lounge.com',
    search: (q) => `https://lounge.com/search?q=${enc(q)}`,
  },
  {
    id: 'missy-empire',
    name: 'Missy Empire',
    home: 'https://missyempire.com',
    search: (q) => `https://missyempire.com/search?q=${enc(q)}`,
  },
  {
    id: 'rebellious-fashion',
    name: 'Rebellious Fashion',
    home: 'https://rebelliousfashion.com',
    search: (q) => `https://rebelliousfashion.com/search?q=${enc(q)}`,
  },
  {
    id: 'beginning-boutique',
    name: 'Beginning Boutique',
    home: 'https://www.beginningboutique.com.au',
    search: (q) => `https://www.beginningboutique.com.au/search?q=${enc(q)}`,
  },
  {
    id: 'true-classic',
    name: 'True Classic',
    home: 'https://www.trueclassictees.com',
    search: (q) => `https://www.trueclassictees.com/search?q=${enc(q)}`,
  },
  {
    id: 'taylor-stitch',
    name: 'Taylor Stitch',
    home: 'https://www.taylorstitch.com',
    search: (q) => `https://www.taylorstitch.com/search?q=${enc(q)}`,
  },
  {
    id: 'percival',
    name: 'Percival',
    home: 'https://www.percivalclo.com',
    search: (q) => `https://www.percivalclo.com/search?q=${enc(q)}`,
  },
  {
    id: 'sixth-june',
    name: 'Sixth June',
    home: 'https://www.sixthjune.com',
    search: (q) => `https://www.sixthjune.com/search?q=${enc(q)}`,
  },
  {
    id: 'mack-weldon',
    name: 'Mack Weldon',
    home: 'https://mackweldon.com',
    search: (q) => `https://mackweldon.com/search?q=${enc(q)}`,
  },
  {
    id: 'killstar',
    name: 'Killstar',
    home: 'https://www.killstar.com',
    search: (q) => `https://www.killstar.com/search?q=${enc(q)}`,
  },
  {
    id: 'dolls-kill',
    name: 'Dolls Kill',
    home: 'https://www.dollskill.com',
    search: (q) => `https://www.dollskill.com/search?q=${enc(q)}`,
  },
  {
    id: 'disturbia',
    name: 'Disturbia',
    home: 'https://www.disturbia.co.uk',
    search: (q) => `https://www.disturbia.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'kates-clothing',
    name: "Kate's Clothing",
    home: 'https://www.katesclothing.co.uk',
    search: (q) => `https://www.katesclothing.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'punk-rock-shop',
    name: 'Punk Rock Shop',
    home: 'https://punkrockshop.co.uk',
    search: (q) => `https://punkrockshop.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'rollersnakes',
    name: 'RollerSnakes',
    home: 'https://rollersnakes.co.uk',
    search: (q) => `https://rollersnakes.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'hm',
    name: 'H&M',
    home: 'https://www2.hm.com/en_us',
    search: (q) => `https://www2.hm.com/en_us/search-results.html?q=${enc(q)}`,
  },
  {
    id: 'zara',
    name: 'Zara',
    home: 'https://www.zara.com/us',
    search: (q) => `https://www.zara.com/us/en/search?searchTerm=${enc(q)}`,
  },
  {
    id: 'represent',
    name: 'Represent',
    home: 'https://representclo.com',
    search: (q) => `https://representclo.com/search?q=${enc(q)}`,
  },
  {
    id: 'private-white-vc',
    name: 'Private White V.C.',
    home: 'https://www.privatewhitevc.com',
    search: (q) => `https://www.privatewhitevc.com/search?q=${enc(q)}`,
  },
  {
    id: 'oi-polloi',
    name: 'Oi Polloi',
    home: 'https://www.oipolloi.com',
    search: (q) => `https://www.oipolloi.com/search?q=${enc(q)}`,
  },
  {
    id: 'lucy-and-yak',
    name: "Lucy & Yak",
    home: 'https://lucyandyak.com',
    search: (q) => `https://lucyandyak.com/search?q=${enc(q)}`,
  },
  {
    id: 'lazy-oaf',
    name: "Lazy Oaf",
    home: 'https://www.lazyoaf.com',
    search: (q) => `https://www.lazyoaf.com/search?q=${enc(q)}`,
  },
  {
    id: 'damson-madder',
    name: "Damson Madder",
    home: 'https://damsonmadder.com',
    search: (q) => `https://damsonmadder.com/search?q=${enc(q)}`,
  },
  {
    id: 'nobodys-child',
    name: "Nobody's Child",
    home: 'https://www.nobodyschild.com',
    search: (q) => `https://www.nobodyschild.com/search?q=${enc(q)}`,
  },
  {
    id: 'never-fully-dressed',
    name: "Never Fully Dressed",
    home: 'https://www.neverfullydressed.com',
    search: (q) => `https://www.neverfullydressed.com/search?q=${enc(q)}`,
  },
  {
    id: 'thought',
    name: "Thought",
    home: 'https://www.wearethought.com',
    search: (q) => `https://www.wearethought.com/search?q=${enc(q)}`,
  },
  {
    id: 'rokit',
    name: "Rokit",
    home: 'https://www.rokit.co.uk',
    search: (q) => `https://www.rokit.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'wax-london',
    name: "Wax London",
    home: 'https://www.waxlondon.com',
    search: (q) => `https://www.waxlondon.com/search?q=${enc(q)}`,
  },
  {
    id: 'oliver-spencer',
    name: "Oliver Spencer",
    home: 'https://www.oliverspencer.co.uk',
    search: (q) => `https://www.oliverspencer.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'universal-works',
    name: "Universal Works",
    home: 'https://www.universalworks.co.uk',
    search: (q) => `https://www.universalworks.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'folk',
    name: "Folk",
    home: 'https://www.folkclothing.com',
    search: (q) => `https://www.folkclothing.com/search?q=${enc(q)}`,
  },
  {
    id: 'albam',
    name: "Albam",
    home: 'https://albamclothing.com',
    search: (q) => `https://albamclothing.com/search?q=${enc(q)}`,
  },
  {
    id: 'finisterre',
    name: "Finisterre",
    home: 'https://finisterre.com',
    search: (q) => `https://finisterre.com/search?q=${enc(q)}`,
  },
  {
    id: 'sugarhill-brighton',
    name: "Sugarhill Brighton",
    home: 'https://www.sugarhillbrighton.com',
    search: (q) => `https://www.sugarhillbrighton.com/search?q=${enc(q)}`,
  },
  {
    id: 'soot-and-ty',
    name: "Soot and Ty",
    home: 'https://www.sootandty.com',
    search: (q) => `https://www.sootandty.com/search?q=${enc(q)}`,
  },
  {
    id: 'stuart-trevor',
    name: "Stuart Trevor",
    home: 'https://stuarttrevor.com',
    search: (q) => `https://stuarttrevor.com/search?q=${enc(q)}`,
  },
  {
    id: 'bound',
    name: "bound",
    home: 'https://wearebound.co.uk',
    search: (q) => `https://wearebound.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'second-stories',
    name: "Second Stories",
    home: 'https://secondstories.co.uk',
    search: (q) => `https://secondstories.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'busby-and-fox',
    name: "Busby & Fox",
    home: 'https://www.busbyandfox.com',
    search: (q) => `https://www.busbyandfox.com/search?q=${enc(q)}`,
  },
  {
    id: 'aym-studio',
    name: "AYM Studio",
    home: 'https://www.aym-studio.com',
    search: (q) => `https://www.aym-studio.com/search?q=${enc(q)}`,
  },
  {
    id: 'peregrine',
    name: "Peregrine Clothing",
    home: 'https://www.peregrineclothing.co.uk',
    search: (q) => `https://www.peregrineclothing.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'bee-inspired',
    name: "Bee Inspired",
    home: 'https://beeinspiredclothing.com',
    search: (q) => `https://beeinspiredclothing.com/search?q=${enc(q)}`,
  },
  {
    id: 'baukjen',
    name: "Baukjen",
    home: 'https://www.baukjen.com',
    search: (q) => `https://www.baukjen.com/search?q=${enc(q)}`,
  },
  {
    id: 'aspiga',
    name: "Aspiga",
    home: 'https://www.aspiga.com',
    search: (q) => `https://www.aspiga.com/search?q=${enc(q)}`,
  },
  {
    id: 'maebe',
    name: "Maebe",
    home: 'https://maebe.co.uk',
    search: (q) => `https://maebe.co.uk/search?q=${enc(q)}`,
  },
  {
    id: 'jaded-london',
    name: "Jaded London",
    home: 'https://www.jadedldn.com',
    search: (q) => `https://www.jadedldn.com/search?q=${enc(q)}`,
  },
  {
    id: 'hudson-shoes',
    name: "Hudson Shoes",
    home: 'https://hudsonshoes.com',
    search: (q) => `https://hudsonshoes.com/search?q=${enc(q)}`,
  },
  {
    id: 'drakes',
    name: "Drake's",
    home: 'https://www.drakes.com',
    search: (q) => `https://www.drakes.com/search?q=${enc(q)}`,
  },
];

export function retailerFor(key: string): Retailer | undefined {
  return RETAILERS.find((r) => r.name === key || r.id === key);
}
