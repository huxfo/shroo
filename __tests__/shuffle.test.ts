import { shuffle } from '@/constants/shuffle';

describe('shuffle', () => {
  it('returns a permutation — same elements, same length, original untouched', () => {
    const original = [1, 2, 3, 4, 5];
    const result = shuffle(original);
    expect(result).toHaveLength(original.length);
    expect([...result].sort()).toEqual([...original].sort());
    expect(original).toEqual([1, 2, 3, 4, 5]);
  });

  it('is deterministic for a given rng, and different rngs can give different orders', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const seq = [0.9, 0.1, 0.8, 0.2, 0.7, 0.3, 0.6];
    let i = 0;
    const rngA = () => seq[i++ % seq.length];
    const a1 = shuffle(items, rngA);
    i = 0;
    const a2 = shuffle(items, rngA);
    expect(a1).toEqual(a2);

    const rngB = () => 0; // always picks index 0 — a different, legitimate permutation
    const b = shuffle(items, rngB);
    expect(b).not.toEqual(a1);
    expect([...b].sort()).toEqual([...items].sort());
  });

  it('handles empty and single-item lists', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle([1])).toEqual([1]);
  });
});
