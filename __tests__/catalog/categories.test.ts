import { categoryFor, iconFor, isClothingOrShoes } from '@/constants/catalog/categories';

describe('categoryFor / iconFor', () => {
  it('maps a known product_type exactly', () => {
    expect(categoryFor('Dresses', 'Anything')).toBe('skirt');
    expect(categoryFor('Bags', 'Anything')).toBe('bag');
    expect(iconFor('Bags', 'Anything')).toBe('bag-handle-outline');
    expect(iconFor('Shoes', 'Anything')).toBe('footsteps-outline');
  });

  it('falls back to title patterns when the type is unstated or unknown', () => {
    expect(categoryFor(undefined, 'Oversized Denim Jacket')).toBe('jacket');
    expect(categoryFor('Some Weird Unlisted Type', 'Leather Tote Bag')).toBe('bag');
  });

  it('defaults to piece when nothing matches', () => {
    expect(categoryFor(undefined, 'Mystery Item')).toBe('piece');
  });
});

describe('isClothingOrShoes', () => {
  it('drops things that aren’t worn, by the shop’s own type', () => {
    expect(isClothingOrShoes('General Stuff', 'CRUSHED SKULLS - General Stuff (METAL BLADE RECORDS)')).toBe(false);
    expect(isClothingOrShoes('Gift Voucher', 'Finisterre Gift Voucher')).toBe(false);
    expect(isClothingOrShoes('Donation', 'Climate Coalition Donation')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Climate Coalition Donation')).toBe(false);
    expect(isClothingOrShoes('BOOKS & MAGS', 'Proper Magazine Issue 53')).toBe(false);
    expect(isClothingOrShoes('DRINKWARE', 'YETI Rambler 8oz Cup')).toBe(false);
    expect(isClothingOrShoes('Dog Accessories', 'Dog Lead | Silver')).toBe(false);
    expect(isClothingOrShoes('Snowboard > Goggles', 'Anon Sync Snow Goggles')).toBe(false);
    expect(isClothingOrShoes(undefined, 'FATSO Mini Dark Chocolate Bars – 40g')).toBe(false);
    expect(isClothingOrShoes('Dresses', 'Chocolate Satin Halter Maxi Dress')).toBe(true);
    // Garments whose type or name shares a word stay.
    expect(isClothingOrShoes('Games Blazer', 'Brown Tweed Games Blazer')).toBe(true);
    expect(isClothingOrShoes('Cardigans', 'Chunky Cable Knit Cardigan')).toBe(true);
    expect(isClothingOrShoes('Hoodie', 'Team Hoodie - Bottle Green')).toBe(true);
    expect(isClothingOrShoes('Snowboard > Jackets', 'Crystal Clear Snow Jacket')).toBe(true);
  });

  it('carries hats — the one accessory the shop pages sell (the menu has a "hats" section)', () => {
    expect(isClothingOrShoes('Hats', 'Bucket Hat')).toBe(true);
    expect(isClothingOrShoes(undefined, 'Nylon Running Cap Aqua')).toBe(true);
    expect(isClothingOrShoes(undefined, 'Cap Sleeve Satin Top')).toBe(true);
  });

  it('never carries occult or satanic imagery, whatever the garment', () => {
    expect(isClothingOrShoes('Bags', 'Baphomet Handbag')).toBe(false);
    expect(isClothingOrShoes('T-Shirts', 'Pentagram Logo Tee')).toBe(false);
    expect(isClothingOrShoes('Jumpsuits', 'Witchmarked Tailored Jumpsuit')).toBe(false);
    expect(isClothingOrShoes('Dresses', 'Ouija Board Slip Dress')).toBe(false);
    // Whole words only: these are fine.
    expect(isClothingOrShoes('Tops', 'Bahari Top - Coastal Shell')).toBe(true);
    expect(isClothingOrShoes('Tops', 'ISATANA TOP - SILVER')).toBe(true);
  });

  it('leaves out statues, homeware, toys and kids\' sizes', () => {
    expect(isClothingOrShoes(undefined, 'Baphomet Resin Statue')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Ana-Tomic Vase')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Kreepy Kuties: Gonk Plush Toy')).toBe(false);
    expect(isClothingOrShoes(undefined, 'DC Rebound High-Top EV Shoes - Black/Glow - Kids')).toBe(false);
  });

  it('keeps genuine garments', () => {
    expect(isClothingOrShoes('Dresses', 'Printed Maxi Dress')).toBe(true);
    expect(isClothingOrShoes('Jackets', 'Faux Leather Biker Jacket')).toBe(true);
    expect(isClothingOrShoes(undefined, 'Oversized Hoodie')).toBe(true);
  });

  it('keeps shoes', () => {
    expect(isClothingOrShoes('Shoes', 'Platform Boots')).toBe(true);
    expect(isClothingOrShoes(undefined, 'Chunky Platform Sneaker')).toBe(true);
  });

  it('keeps underwear, socks and activewear — real clothing filed under "piece"', () => {
    expect(isClothingOrShoes('Lingerie', 'Lace Bra')).toBe(true);
    expect(isClothingOrShoes('Underwear', "Men's Boxer Briefs")).toBe(true);
    expect(isClothingOrShoes('Socks', 'Ribbed Crew Socks')).toBe(true);
    expect(isClothingOrShoes('Activewear', 'Seamless Leggings')).toBe(true);
  });

  it('keeps multi-item clothing bundles', () => {
    expect(isClothingOrShoes(undefined, '3-Pack Variety T-Shirts')).toBe(true);
  });

  it('excludes bags, jewellery and other accessories', () => {
    expect(isClothingOrShoes('Bags', 'Leather Tote')).toBe(false);
    expect(isClothingOrShoes('Necklaces', 'Gold Chain Necklace')).toBe(false);
    expect(isClothingOrShoes('Belts', 'Woven Belt')).toBe(false);
    expect(isClothingOrShoes('Sunglasses', 'Round Sunglasses')).toBe(false);
    expect(isClothingOrShoes('Hair Accessories', 'Claw Clip')).toBe(false);
    expect(isClothingOrShoes('Scarves', 'Silk Scarf')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Crossbody Shoulder Bag')).toBe(false);
  });

  it('excludes beauty and non-apparel catch-all types', () => {
    expect(isClothingOrShoes('Beauty', 'Matte Lipstick')).toBe(false);
    expect(isClothingOrShoes('Specialty', 'Something')).toBe(false);
    expect(isClothingOrShoes('Baddest', 'Something Else')).toBe(false);
    expect(isClothingOrShoes('Badge', 'Band Logo Pin')).toBe(false);
    expect(isClothingOrShoes('Books', 'A Novel')).toBe(false);
  });

  it('excludes non-apparel listings by title signal even with no helpful type', () => {
    expect(isClothingOrShoes(undefined, '£25 Gift Card')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Band Logo Phone Case')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Matte Lip Gloss')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Vinyl Record')).toBe(false);
  });

  it('only trusts ambiguous nouns (candle, blanket, plush, umbrella...) against the type field, never the title', () => {
    // These words also show up as fabric/print/style language in real garment names.
    expect(isClothingOrShoes('Hoodies', 'Hug & Snug Blanket Hoodie')).toBe(true);
    expect(isClothingOrShoes('Maxi', 'Under The Candle Light Maxi Dress')).toBe(true);
    expect(isClothingOrShoes('Shoes', 'Soft Plush Indoor Mules')).toBe(true);
    expect(isClothingOrShoes('Costumes', 'Umbrella Nanny Costume')).toBe(true);
    // But the same words as the shop's own stated type are trustworthy.
    expect(isClothingOrShoes('Candle Holders', 'Skull Candle Holder')).toBe(false);
    expect(isClothingOrShoes('Blankets', 'Fleece Throw Blanket')).toBe(false);
    expect(isClothingOrShoes('Umbrella', 'Kihilist Umbrella')).toBe(false);
  });

  it('does not let generic junk-sounding type labels override a real garment', () => {
    // "unpublished"/"rewards" turned out, on the real catalogue, to also tag
    // genuine sweaters, shorts and jackets — not safe as a blanket exclude.
    expect(isClothingOrShoes('Unpublished', 'Oversized Knit Sweater')).toBe(true);
    expect(isClothingOrShoes('Rewards', 'Limited Edition Offstage Hoodie')).toBe(true);
  });
});
