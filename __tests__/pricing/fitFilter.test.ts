import { knownAvailability, unknownAvailability } from '@/constants/catalog/availability';
import { fitFilterActive, fitsProfile } from '@/constants/fitFilter';

/**
 * The feed filter a fit profile actually drives. The one rule every case here
 * checks: never filter OUT on anything less than a confirmed signal — see the
 * doc comment on `constants/fitFilter.ts`.
 */

const top = (availability: ReturnType<typeof knownAvailability>) => ({
  title: 'Ribbed Knit Top',
  brand: 'Oh Polly',
  icon: 'shirt-outline' as const,
  availability,
});

const shoe = (availability: ReturnType<typeof knownAvailability>) => ({
  title: 'Strappy High Heel',
  brand: 'Public Desire',
  icon: 'footsteps-outline' as const,
  availability,
});

const bag = (availability: ReturnType<typeof knownAvailability>) => ({
  title: 'Mini Shoulder Bag',
  brand: 'Edikted',
  icon: 'bag-handle-outline' as const,
  availability,
});

describe('fitFilterActive', () => {
  it('is false with no fit data at all', () => {
    expect(fitFilterActive({})).toBe(false);
  });

  it('is true with just a usual top size', () => {
    expect(fitFilterActive({ sizeTop: 'M' })).toBe(true);
  });

  it('is true with just measurements', () => {
    expect(fitFilterActive({ measurements: { chestCm: 90 } })).toBe(true);
  });
});

describe('fitsProfile', () => {
  it('shows everything when no fit profile is set', () => {
    const item = top(knownAvailability(['S', 'M', 'L'], ['S'], 1));
    expect(fitsProfile(item, {})).toBe(true); // M is sold out, but there's nothing to judge it against
  });

  it('shows an item the shop has not answered on yet', () => {
    const item = top(unknownAvailability('not-checked'));
    expect(fitsProfile(item, { sizeTop: 'M' })).toBe(true);
  });

  it('shows an accessory with no size dimension regardless of profile', () => {
    const item = bag(knownAvailability([], [], 1, true));
    expect(fitsProfile(item, { sizeTop: 'M', measurements: { chestCm: 90 } })).toBe(true);
  });

  it('hides a usual-size item the shop confirms is sold out in that exact size', () => {
    const item = top(knownAvailability(['S', 'M', 'L'], ['S', 'L'], 1));
    expect(fitsProfile(item, { sizeTop: 'M' })).toBe(false);
  });

  it('shows a usual-size item that is in stock', () => {
    const item = top(knownAvailability(['S', 'M', 'L'], ['S', 'M', 'L'], 1));
    expect(fitsProfile(item, { sizeTop: 'M' })).toBe(true);
  });

  it('shows a usual-size item when the label is not even one this shop publishes — a format mismatch, not a fit signal', () => {
    const item = top(knownAvailability(['UK 8', 'UK 10', 'UK 12'], ['UK 8'], 1));
    expect(fitsProfile(item, { sizeTop: 'M' })).toBe(true);
  });

  it('judges a bottom-garment title against sizeBottom, not sizeTop', () => {
    const jeans = { title: 'Wide Leg Jeans', brand: 'Edikted', icon: 'shirt-outline' as const, availability: knownAvailability(['26', '28', '30'], ['26'], 1) };
    // sizeTop alone says nothing about a pair of jeans — garmentOf(title) is 'bottom'.
    expect(fitsProfile(jeans, { sizeTop: 'M' })).toBe(true);
    expect(fitsProfile(jeans, { sizeBottom: '28' })).toBe(false);
    expect(fitsProfile(jeans, { sizeBottom: '26' })).toBe(true);
  });

  it('judges a shoe against measurements, never against a free-text top/bottom size', () => {
    const item = shoe(knownAvailability(['38', '39', '40'], ['38', '40'], 1));
    // No footCm given — usual top/bottom size can't drive a shoe suggestion at all.
    expect(fitsProfile(item, { sizeTop: 'M', sizeBottom: '28' })).toBe(true);
  });

  it('hides a shoe size the measurements place outside what is in stock', () => {
    // 25.4cm foot lands in the 39 bucket (24.4–25.1 is 39... let's use a clearer value).
    const item = shoe(knownAvailability(['38', '39', '40'], ['38', '40'], 1));
    expect(fitsProfile(item, { measurements: { footCm: 24.6 } })).toBe(false); // 39 sold out
    expect(fitsProfile(item, { measurements: { footCm: 25.4 } })).toBe(true); // 40 in stock
  });
});
