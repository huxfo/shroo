import { genderFromTags } from '@/constants/catalog/live/gender';

/** Real tag shapes from shops Shroo reads (sampled Dec 2026). */
describe('genderFromTags — which department a shop tagged a piece for', () => {
  it('reads a plain tag', () => {
    expect(genderFromTags('maxi', ['SizeChart-WomensClothing', 'WOMENS'])).toBe('women');
    expect(genderFromTags('Outerwear', ['Men', 'Men-latest arrivals'])).toBe('men');
    expect(genderFromTags('', ['Menswear: Jackets'])).toBe('men');
    expect(genderFromTags('Dresses', ['collection-womenswear'])).toBe('women');
  });

  it('reads tags joined with underscores or colons', () => {
    expect(genderFromTags('Tee', ['Gender_Mens'])).toBe('men');
    expect(genderFromTags('Clothing > T-Shirts', ['DEPARTMENT_Clothing', 'GENDER_Mens'])).toBe('men');
    expect(genderFromTags('', ['categoryfields:mens'])).toBe('men');
  });

  it('skips tags that say FALSE', () => {
    // Rokit: a men's sweatshirt used to land in women's.
    expect(genderFromTags('Hoodies & Sweatshirts', ['ATT|Category two|Mens', 'ATT|Mens|TRUE', 'ATT|Unisex|FALSE', 'ATT|Womens|FALSE'])).toBe('men');
    expect(genderFromTags('Jackets', ['ATT|Category two|Womens', 'ATT|Mens|FALSE', 'ATT|Unisex|FALSE', 'ATT|Womens|TRUE'])).toBe('women');
  });

  it('skips size-guide tags', () => {
    expect(
      genderFromTags('Jeans', ['ATT|Category two|Womens', 'ATT|Mens|FALSE', 'ATT|Size guide|block-size-guide-jeans-trousers-mens', 'ATT|Womens|TRUE']),
    ).toBe('women');
  });

  it('calls a piece tagged for both sides unisex', () => {
    expect(genderFromTags('Socks', ['Mens', 'Womens'])).toBe('unisex');
    expect(genderFromTags('Accessories', ['Gender_Mens', 'Gender_Womens'])).toBe('unisex');
    expect(genderFromTags('Jeans', ['ATT|Category two|Unisex', 'ATT|Mens|TRUE', 'ATT|Unisex|TRUE', 'ATT|Womens|TRUE'])).toBe('unisex');
    expect(genderFromTags('', ['Unisex'])).toBe('unisex');
  });

  it('lets a named side beat a loose "unisex" tag', () => {
    expect(genderFromTags('Jackets', ['unisex', 'women', 'womens', 'womenswear'])).toBe('women');
  });

  it('does not read "man" inside other words', () => {
    expect(genderFromTags('Tops', ['man-made fibres', 'Batman', 'mention'])).toBeUndefined();
    expect(genderFromTags('T-Shirts', [])).toBeUndefined();
    expect(genderFromTags(undefined, undefined)).toBeUndefined();
  });

  it('accepts a comma-separated tag string', () => {
    expect(genderFromTags('Shirts', 'Womens, womens outlet')).toBe('women');
  });
});
