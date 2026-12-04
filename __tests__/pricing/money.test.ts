import {
  CURRENCY_SYMBOL,
  decimalToMinor,
  describeMoneyTotal,
  formatMoney,
  formatMoneyTotal,
  repairMoney,
  sumMoney,
} from '@/constants/money';

/**
 * Money arithmetic, kept honest. These guard the two bugs this module exists
 * to make impossible: summing different currencies as one, and losing cents
 * by rounding an item before adding it to a total.
 */

describe('decimalToMinor', () => {
  it('converts a 2-decimal string exactly, including the classic binary-float cases', () => {
    // 19.99 * 100 === 1998.9999999999998 in plain float math — this must not
    // leak through as 1998.
    expect(decimalToMinor('19.99')).toBe(1999);
    expect(decimalToMinor('0.1')).toBe(10);
    expect(decimalToMinor('55.00')).toBe(5500);
    expect(decimalToMinor('55')).toBe(5500);
  });

  it('accepts a number as well as a string', () => {
    expect(decimalToMinor(19.99)).toBe(1999);
  });

  it('returns undefined for anything non-numeric, rather than NaN or 0', () => {
    expect(decimalToMinor('')).toBeUndefined();
    expect(decimalToMinor('not a price')).toBeUndefined();
    expect(decimalToMinor(undefined)).toBeUndefined();
  });
});

describe('formatMoney', () => {
  it('formats with the right symbol per currency', () => {
    expect(formatMoney(5500, 'USD')).toBe('$55.00');
    expect(formatMoney(5500, 'GBP')).toBe('£55.00');
    expect(formatMoney(100, 'EUR')).toBe('€1.00');
  });

  it('every currency this catalogue trades in has a symbol', () => {
    for (const code of ['USD', 'GBP', 'EUR', 'AUD', 'CAD']) {
      expect(CURRENCY_SYMBOL[code]).toBeTruthy();
    }
  });

  it('falls back to no symbol for an unrecognised code, rather than guessing one', () => {
    expect(formatMoney(100, 'JPY')).toBe('1.00');
  });

  it('never drops a cent to rounding at the display step', () => {
    expect(formatMoney(1999, 'USD')).toBe('$19.99');
    expect(formatMoney(101, 'USD')).toBe('$1.01');
  });
});

describe('sumMoney', () => {
  it('sums same-currency amounts exactly, in minor units', () => {
    const total = sumMoney([
      { priceMinor: 3000, currency: 'USD' },
      { priceMinor: 4500, currency: 'USD' },
    ]);
    expect(total).toEqual({ parts: [{ currency: 'USD', minor: 7500 }], unpriced: 0 });
  });

  it('never rounds an individual amount before summing — three fractional-cent-prone prices still add up exactly', () => {
    // $19.33 + $19.99 + $24.50, each converted via decimalToMinor first (as a
    // live product would be), summed as integers.
    const amounts = ['19.33', '19.99', '24.50'].map((d) => ({ priceMinor: decimalToMinor(d), currency: 'USD' }));
    const total = sumMoney(amounts);
    expect(total.parts).toEqual([{ currency: 'USD', minor: 6382 }]);
    expect(formatMoney(total.parts[0].minor, 'USD')).toBe('$63.82');
  });

  it('keeps currencies apart rather than adding them together', () => {
    const total = sumMoney([
      { priceMinor: 3000, currency: 'USD' },
      { priceMinor: 2000, currency: 'GBP' },
    ]);
    expect(total.parts).toEqual(
      expect.arrayContaining([
        { currency: 'USD', minor: 3000 },
        { currency: 'GBP', minor: 2000 },
      ]),
    );
    expect(total.parts).toHaveLength(2);
  });

  it('counts an item with no price as unpriced, never as a zero added to the total', () => {
    const total = sumMoney([
      { priceMinor: 3000, currency: 'USD' },
      { priceMinor: undefined, currency: undefined },
      { priceMinor: 1000, currency: undefined }, // currency missing — still unpriced
    ]);
    expect(total).toEqual({ parts: [{ currency: 'USD', minor: 3000 }], unpriced: 2 });
  });

  it('an empty input has no parts and nothing unpriced', () => {
    expect(sumMoney([])).toEqual({ parts: [], unpriced: 0 });
  });
});

describe('formatMoneyTotal / describeMoneyTotal', () => {
  it('joins multiple currencies with " + "', () => {
    const total = sumMoney([
      { priceMinor: 3000, currency: 'USD' },
      { priceMinor: 2000, currency: 'GBP' },
    ]);
    expect(formatMoneyTotal(total)).toBe('$30.00 + £20.00');
  });

  it('reads as a plain dash when there is nothing priced and nothing unpriced', () => {
    expect(formatMoneyTotal({ parts: [], unpriced: 0 })).toBe('—');
  });

  it('says so when nothing could be priced at all', () => {
    expect(formatMoneyTotal({ parts: [], unpriced: 3 })).toBe('no confirmed prices');
  });

  it('describeMoneyTotal appends the unpriced count only when there is one', () => {
    expect(describeMoneyTotal({ parts: [{ currency: 'USD', minor: 3000 }], unpriced: 0 })).toBe('$30.00');
    expect(describeMoneyTotal({ parts: [{ currency: 'USD', minor: 3000 }], unpriced: 2 })).toBe('$30.00 · 2 unpriced');
  });
});

describe('repairMoney', () => {
  it('passes through a fully-formed record unchanged', () => {
    const v = { price: '$55.00', priceMinor: 5500, currency: 'USD', wasPrice: '$70.00', wasPriceMinor: 7000 };
    expect(repairMoney(v)).toEqual(v);
  });

  it('treats a legacy record (old priceValue, no currency) as unpriced rather than guessing a currency', () => {
    // What a pre-this-fix saved item actually looked like on disk.
    const legacy = { price: '$30.00', priceValue: 30 };
    expect(repairMoney(legacy)).toEqual({
      price: undefined,
      priceMinor: undefined,
      currency: undefined,
      wasPrice: undefined,
      wasPriceMinor: undefined,
    });
  });

  it('treats price/priceMinor/currency as one unit — any one missing drops all three', () => {
    expect(repairMoney({ price: '$30.00', priceMinor: 3000 })).toMatchObject({ price: undefined, priceMinor: undefined, currency: undefined });
    expect(repairMoney({ priceMinor: 3000, currency: 'USD' })).toMatchObject({ price: undefined, priceMinor: undefined, currency: undefined });
    expect(repairMoney({ price: '$30.00', currency: 'USD' })).toMatchObject({ price: undefined, priceMinor: undefined, currency: undefined });
  });

  it('drops wasPrice on its own if it is incomplete, without touching a valid price', () => {
    const repaired = repairMoney({ price: '$30.00', priceMinor: 3000, currency: 'USD', wasPriceMinor: 4000 });
    expect(repaired.price).toBe('$30.00');
    expect(repaired.priceMinor).toBe(3000);
    expect(repaired.wasPrice).toBeUndefined();
    expect(repaired.wasPriceMinor).toBeUndefined();
  });

  it('an empty record is unpriced, not a crash', () => {
    expect(repairMoney({})).toEqual({
      price: undefined,
      priceMinor: undefined,
      currency: undefined,
      wasPrice: undefined,
      wasPriceMinor: undefined,
    });
  });
});
