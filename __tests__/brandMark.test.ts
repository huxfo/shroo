import { markBox } from '@/components/BrandMark';

describe('markBox', () => {
  it('leaves a square logo at the full size', () => {
    expect(markBox(1, 26)).toEqual({ width: 26, height: 26 });
  });

  it('gives a wide logo the same area as the square, not the same height', () => {
    const { width, height } = markBox(69 / 27, 26); // Percival's key
    expect(height).toBeLessThan(26);
    expect(width * height).toBeGreaterThan(26 * 26 * 0.9);
    expect(width * height).toBeLessThan(26 * 26 * 1.1);
  });

  it('caps a tall logo at the full height', () => {
    expect(markBox(22 / 32, 32)).toEqual({ width: 22, height: 32 });
  });
});
