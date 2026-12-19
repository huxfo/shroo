/**
 * The "you're listed" email to each shop already on Shroo, sent from the admin
 * page (/api/admin/shop-emails) through Resend, one batch at a time.
 *
 * Every address was read from the shop's own website on 18 Dec 2026. Shops
 * with no published email (contact form or Instagram only) are not here: Sam
 * contacts those by hand. The same list, with notes, is in the project's
 * outreach folder.
 */

export type ShopEmailTarget = { id: string; name: string; to: string; batch: number };

export const SHOP_EMAIL_BATCHES: Record<number, string> = {
  1: 'Manchester and nearby',
  2: 'rest of the UK',
  4: 'Manchester shops added 18 Dec',
};

export const SHOP_EMAIL_TARGETS: ShopEmailTarget[] = [
  { id: "steranko", name: "Steranko", to: "info@steranko.co.uk", batch: 1 },
  { id: "yards-store", name: "Yards Store", to: "manchester@yardsstore.com", batch: 1 },
  { id: "parasol-store", name: "Parasol Store", to: "hello@parasolstore.co.uk", batch: 1 },
  { id: "beaumont-organic", name: "Beaumont Organic", to: "nelson@beaumontorganic.com", batch: 1 },
  { id: "the-norah-store", name: "The Norah Store", to: "customercare@thenorahstore.com", batch: 1 },
  { id: "mcqueen-independent", name: "McQueen Independent", to: "mcqueenindependent@gmail.com", batch: 1 },
  { id: "pop-boutique", name: "Pop Boutique", to: "buy-pop@pop-boutique.com", batch: 1 },
  { id: "room-14", name: "Room 14 Menswear", to: "rowan@room14menswear.co.uk", batch: 1 },
  { id: "this-thing-of-ours", name: "This Thing Of Ours", to: "info@thisthingofours.co.uk", batch: 1 },
  { id: "clints", name: "Clints", to: "orders@clints.co", batch: 1 },
  { id: "permanent-orbit", name: "Permanent Orbit", to: "permanentorbit@gmail.com", batch: 1 },
  { id: "sylk", name: "SYLK", to: "contact@sylk-store.com", batch: 1 },
  { id: "vintage-folk", name: "Vintage Folk", to: "hello@vintage-folk.com", batch: 1 },
  { id: "uskees", name: "Uskees", to: "info@uskees.com", batch: 1 },
  { id: "retro-rehab", name: "Retro Rehab", to: "hello@retro-rehab.co.uk", batch: 1 },
  { id: "boda-skins", name: "Boda Skins", to: "hello@bodaskins.com", batch: 1 },
  { id: "the-dolls-house", name: "The Dolls House", to: "info@thedollshousefashion.com", batch: 1 },
  { id: "represent", name: "Represent", to: "customersupport@representclo.com", batch: 1 },
  { id: "private-white-vc", name: "Private White V.C.", to: "customercare@privatewhitevc.com", batch: 1 },
  { id: "oi-polloi", name: "Oi Polloi", to: "info@oipolloi.com", batch: 1 },
  { id: "peregrine", name: "Peregrine Clothing", to: "support@peregrineclothing.co.uk", batch: 1 },
  { id: "lucy-and-yak", name: "Lucy & Yak", to: "collabs@lucyandyak.com", batch: 2 },
  { id: "damson-madder", name: "Damson Madder", to: "info@damsonmadder.com", batch: 2 },
  { id: "nobodys-child", name: "Nobody's Child", to: "nc_partnerships@nobodyschild.com", batch: 2 },
  { id: "never-fully-dressed", name: "Never Fully Dressed", to: "love@neverfullydressed.com", batch: 2 },
  { id: "thought", name: "Thought", to: "orders@wearethought.com", batch: 2 },
  { id: "rokit", name: "Rokit", to: "customercare@rokit.co.uk", batch: 2 },
  { id: "oliver-spencer", name: "Oliver Spencer", to: "info@oliverspencer.co.uk", batch: 2 },
  { id: "folk", name: "Folk", to: "support@help.folkclothing.com", batch: 2 },
  { id: "albam", name: "Albam", to: "info@albamclothing.com", batch: 2 },
  { id: "finisterre", name: "Finisterre", to: "hello@finisterre.com", batch: 2 },
  { id: "sugarhill-brighton", name: "Sugarhill Brighton", to: "hello@sugarhillbrighton.com", batch: 2 },
  { id: "soot-and-ty", name: "Soot and Ty", to: "zak@sootandty.com", batch: 2 },
  { id: "stuart-trevor", name: "Stuart Trevor", to: "info@stuarttrevor.com", batch: 2 },
  { id: "busby-and-fox", name: "Busby & Fox", to: "hello@busbyandfox.com", batch: 2 },
  { id: "bee-inspired", name: "Bee Inspired", to: "support@bee-inspiredclothing.com", batch: 2 },
  { id: "baukjen", name: "Baukjen", to: "theteam@baukjen.com", batch: 2 },
  { id: "aspiga", name: "Aspiga", to: "marketing@aspiga.com", batch: 2 },
  { id: "maebe", name: "Maebe", to: "care@maebe.co.uk", batch: 2 },
  { id: "jaded-london", name: "Jaded London", to: "press@jadedldn.com", batch: 2 },
  { id: "hudson-shoes", name: "Hudson Shoes", to: "help@hudsonshoes.com", batch: 2 },
  { id: "drakes", name: "Drake's", to: "concierge@drakes.com", batch: 2 },
  { id: "jigsaw", name: "Jigsaw", to: "jigsawpress@insidejigsaw.com", batch: 2 },
  { id: "percival", name: "Percival", to: "hello@percivalclo.com", batch: 2 },
  { id: "kates-clothing", name: "Kate's Clothing", to: "hello@katesclothing.co.uk", batch: 2 },
  { id: "punk-rock-shop", name: "Punk Rock Shop", to: "alex@punkrockshop.co.uk", batch: 2 },
  { id: "rollersnakes", name: "RollerSnakes", to: "support@rollersnakes.co.uk", batch: 2 },
  { id: "community-clothing", name: "Community Clothing", to: "hello@communityclothing.co.uk", batch: 2 },
  { id: "2tall", name: "2tall.com", to: "hello@2tall.com", batch: 2 },
  { id: "collectif", name: "Collectif", to: "hello@collectiflondon.com", batch: 2 },
  { id: "hell-bunny", name: "Hell Bunny", to: "help@hellbunny.com", batch: 2 },
  { id: "sister-jane", name: "Sister Jane", to: "hello@sisterjane.com", batch: 2 },
  { id: "howies", name: "howies", to: "info@howies.co.uk", batch: 2 },
  { id: "run-and-fly", name: "Run & Fly", to: "hello@runandfly.co.uk", batch: 2 },
  { id: "silverstick", name: "Silverstick", to: "info@silverstick.co.uk", batch: 2 },
  { id: "wawwa", name: "WAWWA", to: "hi@wawwa.co", batch: 4 },
  { id: "beg-steal-borrow", name: "Beg, Steal & Borrow", to: "admin@begstealborrow.co.uk", batch: 4 },
  { id: "evie-joynes", name: "Evie Joynes", to: "faye@eviejoynes.com", batch: 4 },
  { id: "deidei", name: "Deidei", to: "hello@deidei.co.uk", batch: 4 },
];
