import { normalizeCategory, sortWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { makeWardrobeItem } from '../helpers/factories';

describe('normalizeCategory', () => {
  it('trims and collapses internal whitespace', () => {
    expect(normalizeCategory('  Winter   Clothes ')).toBe('Winter Clothes');
    expect(normalizeCategory('Going Out')).toBe('Going Out');
    expect(normalizeCategory('\tfestival\n')).toBe('festival');
  });

  it('leaves an already-clean name unchanged', () => {
    expect(normalizeCategory('Work')).toBe('Work');
  });
});

describe('sortWardrobe', () => {
  const items: WardrobeItem[] = [
    makeWardrobeItem({ id: 'c', priceMinor: 2000, brand: 'Zara', title: 'b', savedAt: 300 }),
    makeWardrobeItem({ id: 'a', priceMinor: 5000, brand: 'H&M', title: 'a', savedAt: 100 }),
    makeWardrobeItem({ id: 'b', priceMinor: 2000, brand: 'H&M', title: 'z', savedAt: 200 }),
  ];

  it('recent — newest first, id as the tiebreak', () => {
    expect(sortWardrobe(items, 'recent').map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('price-asc / price-desc', () => {
    expect(sortWardrobe(items, 'price-asc').map((i) => i.priceMinor)).toEqual([2000, 2000, 5000]);
    expect(sortWardrobe(items, 'price-desc').map((i) => i.priceMinor)).toEqual([5000, 2000, 2000]);
  });

  it('price ties fall back to recency then id', () => {
    // the two $20 items: c (savedAt 300) before b (savedAt 200)
    expect(sortWardrobe(items, 'price-asc').map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('brand — alphabetical, then title, then id', () => {
    expect(sortWardrobe(items, 'brand').map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the input', () => {
    const copy = [...items];
    sortWardrobe(items, 'price-desc');
    expect(items).toEqual(copy);
  });

  it('is stable — input order never changes the result', () => {
    const shuffled = [items[2], items[0], items[1]];
    expect(sortWardrobe(shuffled, 'recent').map((i) => i.id)).toEqual(
      sortWardrobe(items, 'recent').map((i) => i.id),
    );
    expect(sortWardrobe(shuffled, 'brand').map((i) => i.id)).toEqual(
      sortWardrobe(items, 'brand').map((i) => i.id),
    );
  });
});
