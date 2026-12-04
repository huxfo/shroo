import { browseProducts } from '@/constants/catalog';
import { garmentWord, similarProducts } from '@/constants/similar';

describe('garmentWord', () => {
  it('finds the garment in a title', () => {
    expect(garmentWord('Sunstripe Towelling Shorts - Retro Stripe')).toBe('shorts');
    expect(garmentWord('embellished cowl neck a-line mini dress in silver snake')).toBe('dress');
    expect(garmentWord('Leather Knee Length Coat | Dark Green')).toBe('coat');
  });

  it('prefers the more specific word when there are two', () => {
    expect(garmentWord('Denim Shirt Dress')).toBe('dress');
  });

  it('returns undefined when there is none', () => {
    expect(garmentWord('Dissection - Pack of 5 Guitar Picks')).toBeUndefined();
  });
});

describe('similarProducts', () => {
  const item = browseProducts({ limit: 400 }).find((p) => garmentWord(p.title) === 'dress')!;

  it('never includes the item itself, and keeps to the same kind of garment', () => {
    const out = similarProducts(item, 12);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((p) => p.id === item.id)).toBe(false);
    expect(out.every((p) => /dress/i.test(p.title))).toBe(true);
  });

  it('takes at most two from any one shop', () => {
    const counts = new Map<string, number>();
    for (const p of similarProducts(item, 12)) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });
});
