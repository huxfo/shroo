import { gridColumns, isWideWeb, WIDE_WEB_BREAKPOINT } from '@/hooks/useResponsive';

/**
 * The pure math behind the wide-web layout: when the top nav swaps in, and how
 * many grid columns a window this wide gets. No rendering — see TESTING.md.
 */

describe('isWideWeb', () => {
  it('is false on native at any width', () => {
    expect(isWideWeb('ios', 2000)).toBe(false);
    expect(isWideWeb('android', 2000)).toBe(false);
  });

  it('is false on a narrow/mobile browser', () => {
    expect(isWideWeb('web', WIDE_WEB_BREAKPOINT - 1)).toBe(false);
  });

  it('is true on web at or above the breakpoint', () => {
    expect(isWideWeb('web', WIDE_WEB_BREAKPOINT)).toBe(true);
    expect(isWideWeb('web', WIDE_WEB_BREAKPOINT + 400)).toBe(true);
  });
});

describe('gridColumns', () => {
  it('stays at the base count off web', () => {
    expect(gridColumns('ios', 2000, 2, 5)).toBe(2);
    expect(gridColumns('android', 2000, 1, 3)).toBe(1);
  });

  it('stays at the base count on a narrow web window', () => {
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT - 1, 2, 5)).toBe(2);
  });

  it('is exactly the base count right at the breakpoint', () => {
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT, 2, 5)).toBe(2);
  });

  it('adds a column per step of extra width', () => {
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT + 260, 2, 5)).toBe(3);
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT + 520, 2, 5)).toBe(4);
  });

  it('never exceeds max however wide the window gets', () => {
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT + 10000, 2, 5)).toBe(5);
  });

  it('respects a different base/max pair independently', () => {
    expect(gridColumns('web', WIDE_WEB_BREAKPOINT + 520, 1, 3)).toBe(3);
  });
});
