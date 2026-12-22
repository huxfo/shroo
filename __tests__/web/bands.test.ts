import { bandsOf } from '@/components/grid/PieceBrowser';

const pieces = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));

describe('bandsOf', () => {
  it.each([2, 3, 5])('keeps every piece once and in order, %i across', (across) => {
    for (let n = 0; n < 60; n += 1) expect(bandsOf(pieces(n), across).flatMap((b) => b.items.map((p) => p.id))).toEqual(pieces(n).map((p) => p.id));
  });
  it('shows one large on the left, then on the right, with plain rows between', () => {
    expect(bandsOf(pieces(34), 5).map((b) => [b.large, b.items.length])).toEqual([['left', 7], [null, 10], ['right', 7], [null, 10]]);
  });
  it('puts the last few pieces in plain rows rather than leave a hole beside a large one', () => {
    expect(bandsOf(pieces(3), 5)).toEqual([{ key: '0', items: pieces(3), large: null }]);
  });
});
