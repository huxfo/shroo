import {
  availabilityBlurb,
  isBuyable,
  knownAvailability,
  sizeOptions,
  sizeState,
  unknownAvailability,
} from '@/constants/catalog';

/**
 * The honesty property, stated as tests.
 *
 * The bug being fixed was that "we don't know what's in stock" and "everything
 * is in stock" were the same value — an array. 1,625 captured products had no
 * recorded stock and 700 had no sizes at all, and both were rendered as a full,
 * fully-available size run. Every case below exists so that cannot come back.
 */

const AT = 1_700_000_000_000;

describe('a confirmed reading', () => {
  const a = knownAvailability(['XS', 'S', 'M', 'L'], ['S', 'M'], AT);

  it('reports each size as in stock or sold out', () => {
    expect(sizeState('S', a)).toBe('in-stock');
    expect(sizeState('M', a)).toBe('in-stock');
    expect(sizeState('XS', a)).toBe('sold-out');
    expect(sizeState('L', a)).toBe('sold-out');
  });

  it('matches sizes case- and whitespace-insensitively', () => {
    expect(sizeState(' s ', a)).toBe('in-stock');
    expect(sizeState('m', a)).toBe('in-stock');
  });

  it('calls a size it has never heard of unknown, not sold out', () => {
    expect(sizeState('XXL', a)).toBe('unknown');
  });

  it('is in stock when any size is', () => {
    expect(a.known && a.inStock).toBe(true);
  });

  it('offers the whole run with each size’s state', () => {
    expect(sizeOptions(a)).toEqual([
      { size: 'XS', state: 'sold-out' },
      { size: 'S', state: 'in-stock' },
      { size: 'M', state: 'in-stock' },
      { size: 'L', state: 'sold-out' },
    ]);
  });
});

describe('a confirmed sell-out', () => {
  const a = knownAvailability(['S', 'M'], [], AT);

  it('is not in stock', () => {
    expect(a.known && a.inStock).toBe(false);
  });

  it('marks every size sold out', () => {
    expect(sizeOptions(a).every((o) => o.state === 'sold-out')).toBe(true);
  });

  it('nothing is buyable', () => {
    expect(isBuyable('S', a)).toBe(false);
    expect(isBuyable(undefined, a)).toBe(false);
  });
});

describe('a product with no size dimension', () => {
  it('takes availability from the product-level flag, with no invented sizes', () => {
    const inStock = knownAvailability([], [], AT, true);
    expect(inStock.known && inStock.inStock).toBe(true);
    expect(sizeOptions(inStock)).toEqual([]);

    const gone = knownAvailability([], [], AT, false);
    expect(gone.known && gone.inStock).toBe(false);
  });

  it('is buyable with no size given when the product is in stock', () => {
    expect(isBuyable(undefined, knownAvailability([], [], AT, true))).toBe(true);
  });
});

describe('an unknown reading', () => {
  it('makes every size unknown — never available', () => {
    const a = unknownAvailability('not-checked', ['XS', 'S', 'M']);
    for (const size of ['XS', 'S', 'M']) {
      expect(sizeState(size, a)).toBe('unknown');
      expect(isBuyable(size, a)).toBe(false);
    }
  });

  it('shows the size run it has seen, flagged as unconfirmed', () => {
    const a = unknownAvailability('not-checked', ['S', 'M'], AT);
    expect(sizeOptions(a)).toEqual([
      { size: 'S', state: 'unknown' },
      { size: 'M', state: 'unknown' },
    ]);
  });

  it('is never buyable, with or without a size', () => {
    const a = unknownAvailability('check-failed');
    expect(isBuyable(undefined, a)).toBe(false);
    expect(isBuyable('M', a)).toBe(false);
  });

  it('drops an empty seen-run rather than storing one', () => {
    expect(unknownAvailability('not-checked', []).known).toBe(false);
    const a = unknownAvailability('not-checked', []);
    expect(!a.known && a.sizesSeen).toBeUndefined();
  });

  it('keeps the reason it could not be confirmed', () => {
    expect((unknownAvailability('no-live-source') as { reason: string }).reason).toBe('no-live-source');
    expect((unknownAvailability('delisted') as { reason: string }).reason).toBe('delisted');
  });
});

describe('the copy shown to a shopper', () => {
  it('says how much of the run is in stock', () => {
    expect(availabilityBlurb(knownAvailability(['S', 'M'], ['S', 'M'], AT), 'Edikted')).toBe(
      'All sizes in stock at Edikted.',
    );
    expect(availabilityBlurb(knownAvailability(['S', 'M', 'L'], ['S'], AT), 'Edikted')).toBe(
      '1 of 3 sizes in stock at Edikted.',
    );
    expect(availabilityBlurb(knownAvailability(['S', 'M'], [], AT), 'Edikted')).toBe(
      'Every size is sold out at Edikted.',
    );
  });

  it('never asserts stock when it is unknown', () => {
    for (const reason of ['no-live-source', 'check-failed', 'delisted', 'not-checked'] as const) {
      const text = availabilityBlurb(unknownAvailability(reason, ['S', 'M']), 'Edikted').toLowerCase();
      // It may point the shopper at the shop ("see what's available there") but
      // must never state that anything is in stock or sold out here.
      expect(text).not.toMatch(/\bin stock\b/);
      expect(text).not.toMatch(/\bsizes? (?:are |is )?available\b/);
      expect(text).not.toMatch(/\bsold out\b/);
    }
  });

  it('distinguishes "we cannot check this shop" from "the check failed"', () => {
    expect(availabilityBlurb(unknownAvailability('no-live-source'), 'H&M')).toContain("can't check stock at H&M");
    expect(availabilityBlurb(unknownAvailability('check-failed'), 'H&M')).toContain("Couldn't reach H&M");
    expect(availabilityBlurb(unknownAvailability('delisted'), 'H&M')).toContain('no longer lists');
  });
});
