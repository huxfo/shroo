import { normalizeCategory, sortWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { wardrobeBucket } from '@/constants/wardrobeBuckets';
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

describe('wardrobeBucket', () => {
  const p = (over: Partial<Parameters<typeof wardrobeBucket>[0]>) => ({
    title: '',
    description: '',
    color: '',
    icon: 'shirt-outline' as const,
    ...over,
  });

  it('routes shoes and bags by icon, before any keyword', () => {
    expect(wardrobeBucket(p({ title: 'wool boots', icon: 'footsteps-outline' }))).toBe('shoes & bags');
    expect(wardrobeBucket(p({ title: 'sequin clutch', icon: 'bag-handle-outline' }))).toBe('shoes & bags');
  });

  it('matches occasion / season keywords', () => {
    expect(wardrobeBucket(p({ title: 'sequin bodycon mini dress' }))).toBe('going out');
    expect(wardrobeBucket(p({ title: 'linen shorts' }))).toBe('summer pieces');
    expect(wardrobeBucket(p({ title: 'chunky wool cardigan' }))).toBe('winter layers');
    expect(wardrobeBucket(p({ title: 'straight leg jeans' }))).toBe('denim');
    expect(wardrobeBucket(p({ title: 'tailored blazer' }))).toBe('workwear');
    expect(wardrobeBucket(p({ description: 'a slinky evening gown' }))).toBe('dresses');
    expect(wardrobeBucket(p({ title: 'basic crew-neck tee' }))).toBe('the basics');
  });

  it('falls back to "everyday"', () => {
    expect(wardrobeBucket(p({ title: 'a nondescript thing' }))).toBe('everyday');
  });

  it('checks title, description and colour together', () => {
    expect(wardrobeBucket(p({ title: 'top', color: 'denim blue' }))).toBe('denim');
  });
});
