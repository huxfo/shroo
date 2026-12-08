import { kindOf, PIECE_KINDS } from '@/constants/pieceKinds';

describe('kindOf — the few plain groups a wardrobe is shown under', () => {
  it('has five broad groups, head to toe', () => {
    expect(PIECE_KINDS.map((k) => k.label)).toEqual(['coats & jackets', 'tops & dresses', 'trousers & skirts', 'shoes', 'bags & extras']);
  });

  it('places common pieces', () => {
    expect(kindOf('Skopes Aldgate Overcoat (charcoal)')).toBe('coats');
    expect(kindOf('Wool with Cashmere V-Neck Cardigan')).toBe('tops');
    expect(kindOf('Mariposa Ponte Midi Dress')).toBe('tops');
    expect(kindOf('straight leg jeans')).toBe('bottoms');
    expect(kindOf('leather chelsea boots')).toBe('shoes');
  });

  it('puts anything it cannot place with the extras', () => {
    expect(kindOf('a nondescript thing')).toBe('extras');
  });
});
