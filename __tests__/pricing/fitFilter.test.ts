import { knownAvailability, unknownAvailability } from '@/constants/catalog/availability';
import { fitFilterActive, fitsProfile, yourSizeFor } from '@/constants/fitFilter';

/**
 * "Your size": the gauge on each piece and the rule that hides pieces sold out
 * in your size. It only ever reads the shop's own size list and stock, and
 * never hides anything on less than a confirmed answer from the shop.
 */

const at = 1;
const top = (sizesAll: string[], inStock: string[]) => ({
  title: 'Ribbed Knit Top',
  brand: 'Some Shop',
  icon: 'shirt-outline' as const,
  availability: knownAvailability(sizesAll, inStock, at),
});
const jeans = (sizesAll: string[], inStock: string[]) => ({ ...top(sizesAll, inStock), title: 'Straight Leg Jeans' });
const shoe = (sizesAll: string[], inStock: string[]) => ({ ...top(sizesAll, inStock), title: 'Leather Loafer', icon: 'footsteps-outline' as const });
const bag = { ...top(['One Size'], ['One Size']), title: 'Mini Shoulder Bag' };

describe('fitFilterActive', () => {
  it('is off with nothing given', () => expect(fitFilterActive({})).toBe(false));
  it('is on with a letter, a UK size, a waist or a shoe', () => {
    expect(fitFilterActive({ letter: 'M' })).toBe(true);
    expect(fitFilterActive({ uk: '12' })).toBe(true);
    expect(fitFilterActive({ jeansWaist: '30' })).toBe(true);
    expect(fitFilterActive({ shoe: '7' })).toBe(true);
  });
});

describe('yourSizeFor', () => {
  it('says nothing until the shop has answered', () => {
    const item = { ...top([], []), availability: unknownAvailability('not-checked') };
    expect(yourSizeFor(item, { letter: 'M' })).toBeNull();
    expect(fitsProfile(item, { letter: 'M' })).toBe(true);
  });

  it('says nothing about an accessory', () => {
    expect(yourSizeFor(bag, { letter: 'M' })).toBeNull();
  });

  it('is full when your exact size is listed and in stock', () => {
    expect(yourSizeFor(top(['S', 'M', 'L'], ['M']), { letter: 'M' })?.level).toBe('yes');
    expect(yourSizeFor(top(['UK 10 | EU 36 | US 06', 'UK 12 | EU 38 | US 08'], ['UK 12 | EU 38 | US 08']), { uk: '12' })?.level).toBe('yes');
    expect(yourSizeFor(top(['M/12 - (UK 12/US 8/EU 40)'], ['M/12 - (UK 12/US 8/EU 40)']), { uk: '12' })?.level).toBe('yes');
  });

  it('is half when only a matching label or the next size is in', () => {
    // UK 10 is an M on the standard chart, but the shop never says so.
    expect(yourSizeFor(top(['8', '10', '12'], ['10']), { letter: 'M' })?.level).toBe('close');
    expect(yourSizeFor(top(['S', 'M', 'L'], ['L']), { letter: 'M' })).toMatchObject({ level: 'close', size: 'L' });
  });

  it('is empty, and hides the piece, when your size and the ones either side are sold out', () => {
    const item = top(['XS', 'S', 'M', 'L', 'XL'], ['XS']);
    expect(yourSizeFor(item, { letter: 'L' })?.level).toBe('no');
    expect(fitsProfile(item, { letter: 'L' })).toBe(false);
  });

  it('keeps a piece when the labels can’t be read', () => {
    expect(yourSizeFor(top(['Tall A', 'Tall B'], []), { letter: 'M' })).toBeNull();
  });

  it('reads jeans waist and leg', () => {
    expect(yourSizeFor(jeans(['W30 L32', 'W30 L34', 'W32 L32'], ['W30 L32']), { jeansWaist: '30', jeansLeg: '32' })?.level).toBe('yes');
    expect(yourSizeFor(jeans(['W30 L32', 'W30 L34'], ['W30 L34']), { jeansWaist: '30', jeansLeg: '32' })?.level).toBe('close');
    expect(yourSizeFor(jeans(['26', '28', '30'], ['26']), { jeansWaist: '30' })?.level).toBe('no');
  });

  it('reads UK shoe sizes', () => {
    expect(yourSizeFor(shoe(['UK 6', 'UK 7', 'UK 8'], ['UK 7']), { shoe: '7' })?.level).toBe('yes');
    expect(yourSizeFor(shoe(['6', '7', '8'], ['8']), { shoe: '7.5' })?.level).toBe('close');
    expect(yourSizeFor(shoe(['EU 40', 'EU 41'], ['EU 40']), { shoe: '7' })?.level).toBe('yes');
  });

  it('needs a size for the kind of piece', () => {
    expect(yourSizeFor(shoe(['UK 7'], ['UK 7']), { letter: 'M' })).toBeNull();
  });
});

describe('mixed answers', () => {
  it('never hides jeans in waist sizes from someone who only gave a letter size', () => {
    const item = jeans(['26', '28', '30', '32'], ['26']);
    expect(yourSizeFor(item, { letter: 'M' })).toBeNull();
    expect(fitsProfile(item, { letter: 'M' })).toBe(true);
  });
  it('reads a bare 32 on jeans as a waist', () => {
    expect(yourSizeFor(jeans(['30', '32', '34'], ['32']), { jeansWaist: '32' })?.level).toBe('yes');
  });
});
