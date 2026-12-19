import { isClothingOrShoes } from '@/constants/catalog/categories';
import { cleanTitle, priceOf, type RawProduct } from '@/constants/catalog/live/shopify';

const raw = (prices: number[]): RawProduct => ({
  shopifyId: 1,
  handle: 'x',
  title: 'x',
  options: [],
  images: [],
  variants: prices.map((price, i) => ({ id: i + 1, price, available: true })),
});

describe('catalogue clean-up', () => {
  it('shows a shop title as words, not markup', () => {
    expect(cleanTitle('<b>DREAM</b> Amelie Open Back Midi Dress')).toBe('DREAM Amelie Open Back Midi Dress');
    expect(cleanTitle('<b> Ghospell </b> Lundy Ruffle Shirt')).toBe('Ghospell Lundy Ruffle Shirt');
  });

  it('never prices a piece at £0', () => {
    expect(priceOf(raw([0]))).toBeUndefined();
    expect(priceOf(raw([0, 4500]))?.priceMinor).toBe(4500);
  });

  it('keeps free gifts and tickets out of the feed', () => {
    expect(isClothingOrShoes(undefined, '🎁 Packing Cubes - Stone (100% off)')).toBe(false);
    expect(isClothingOrShoes(undefined, 'Free Gift Tote')).toBe(false);
    expect(isClothingOrShoes('Dresses', 'Amelie Open Back Midi Dress')).toBe(true);
  });
});
