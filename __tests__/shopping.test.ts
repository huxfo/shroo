import { departmentsOf, isKind, kindByKey, kindsFor } from '@/constants/shopping';

const p = (title: string, brand = 'Some Shop', gender?: 'women' | 'men' | 'unisex') => ({ title, brand, gender });
const kind = (key: string) => kindByKey.get(key)!;

describe('departmentsOf — which shop page a piece belongs on', () => {
  it('lets a name that says "women\'s" beat a men\'s-shop label', () => {
    expect(departmentsOf(p('Womens Oatmeal Crop Zip Hoodie', 'True Classic', 'men'))).toEqual(['women']);
    expect(departmentsOf(p("Men's Lambswool Crew", 'Jigsaw'))).toEqual(['men']);
  });

  it('keeps women-led shops\' untagged stock off the men\'s page', () => {
    expect(departmentsOf(p('Blazing Monster Fur Oversize Hoodie', 'Dolls Kill'))).toEqual(['women']);
    expect(departmentsOf(p('Banned Apparel Zima Jumper', "Kate's Clothing"))).toEqual(['women']);
    expect(departmentsOf(p('Lara Velour Lace Up Top', 'Disturbia'))).toEqual(['women']);
  });

  it('reads clear garment words before falling back to both pages', () => {
    expect(departmentsOf(p('Remix High Neck Cut Out Romper'))).toEqual(['women']);
    expect(departmentsOf(p('Logo Beanie'))).toEqual(['women', 'men']);
  });

  it('puts a piece the shop tagged for both on both pages', () => {
    expect(departmentsOf(p('Waffle Sock', 'Folk', 'unisex'))).toEqual(['women', 'men']);
    expect(departmentsOf(p('Black Drummer Hoodie', 'Killstar', 'unisex'))).toEqual(['women', 'men']);
    expect(departmentsOf(p('Unisex Logo Tee', 'Hell Bunny'))).toEqual(['women', 'men']);
  });

  it('keeps undecided clothes off both pages, but lets accessories anyone wears show on both', () => {
    expect(departmentsOf(p('Made Up Wide Denim Pants', 'McQueen Independent'))).toEqual([]);
    expect(departmentsOf(p('Lambswool Beanie Hat - Burgundy', 'Community Clothing'))).toEqual(['women', 'men']);
    expect(departmentsOf(p('Waffle Sock - Clay', 'Folk'))).toEqual(['women', 'men']);
  });

  it('sorts mixed shops\' untagged stock and one-sided shops whatever their tags say', () => {
    expect(departmentsOf(p("Vintage 'Love Will Tear Us Apart' Striped Shirt - Burgundy - XL", 'Stuart Trevor'))).toEqual(['men']);
    expect(departmentsOf(p('Vintage Eddie Bauer Cord Shirt - XL', 'Pop Boutique'))).toEqual(['men']);
    expect(departmentsOf(p('Vintage 50s Rose Pleated Skirt - M', 'Pop Boutique'))).toEqual(['women']);
    expect(departmentsOf(p('Lemon Zest Embellished Shirt', 'Sister Jane', 'men'))).toEqual(['women']);
  });

  it('puts pieces checked by hand where they were put', () => {
    expect(departmentsOf(p('Blue Two Tuck Wide Denim Pants', 'McQueen Independent'))).toEqual(['men']);
    expect(departmentsOf(p('Black Underlayer Lace Top', 'McQueen Independent'))).toEqual(['women']);
    expect(departmentsOf(p('Homework | Fire Candle', 'Folk', 'unisex'))).toEqual([]);
    expect(departmentsOf(p('Bev Butter Yellow Barrel Trousers', 'Lazy Oaf', 'unisex'))).toEqual(['women', 'men']);
  });

  it('trusts the shop\'s own tag over a garment word in the name', () => {
    expect(departmentsOf(p('US Marine Corporal Dress Tunic', 'Stuart Trevor', 'men'))).toEqual(['men']);
  });

  it('keeps untagged stock from one-sided shops on their own page', () => {
    expect(departmentsOf(p('Ma Boheme Top', 'Hell Bunny'))).toEqual(['women']);
    expect(departmentsOf(p('Otto Quilted Overshirt', 'Wax London'))).toEqual(['men']);
    expect(departmentsOf(p('Mae Herringbone Long Coat - Grey', 'Maebe'))).toEqual(['women']);
    expect(departmentsOf(p('Paloma - Puffer Jacket in Blue Polka Dot', 'Lucy & Yak'))).toEqual(['women']);
  });

  it('keeps Run & Fly shirts on the men\'s page and its dresses on the women\'s', () => {
    expect(departmentsOf(p('Cactus Short Sleeve Shirt', 'Run & Fly'))).toEqual(['men']);
    expect(departmentsOf(p('Otters Stretch Belted Tea Dress with Pockets', 'Run & Fly'))).toEqual(['women']);
    expect(departmentsOf(p('Otters Stretch Twill Dungarees', 'Run & Fly'))).toEqual(['women']);
    expect(departmentsOf(p('Gold Corduroy Unisex Western Jacket', 'Run & Fly'))).toEqual(['women', 'men']);
  });
});

describe('menu sub-sections', () => {
  it('offers each department only its own kinds', () => {
    const women = kindsFor('women').map((k) => k.key);
    const men = kindsFor('men').map((k) => k.key);
    expect(women).toEqual(expect.arrayContaining(['dresses', 'bras', 'lingerie', 'jeans', 't-shirts', 'hats']));
    expect(men).toEqual(expect.arrayContaining(['t-shirts', 'jeans', 'trousers', 'hats', 'underwear']));
    expect(men).not.toContain('dresses');
    expect(men).not.toContain('bras');
  });

  it('sorts pieces by the words in their names', () => {
    expect(isKind(p('Cotton Slub Stripe Baby T-shirt'), kind('t-shirts'))).toBe(true);
    expect(isKind(p('Comfort T-Shirt Bra - White'), kind('t-shirts'))).toBe(false);
    expect(isKind(p('Comfort T-Shirt Bra - White'), kind('bras'))).toBe(true);
    expect(isKind(p('Staple Long Sleeve Performance Dress Shirt'), kind('dresses'))).toBe(false);
    expect(isKind(p('Staple Long Sleeve Performance Dress Shirt'), kind('shirts'))).toBe(true);
    expect(isKind(p('Volcom Billow Loose Fit Chino Pants'), kind('trousers'))).toBe(true);
    expect(isKind(p('Oi Polloi Scally Cap Navy'), kind('hats'))).toBe(true);
    expect(isKind(p('Cap Sleeve Satin Top'), kind('hats'))).toBe(false);
    expect(isKind(p('Tides Roll Bikini Top'), kind('bras'))).toBe(false);
  });
});
