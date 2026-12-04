import {
  convertToGBPMinor,
  exchangeRatesReady,
  hydrateExchangeRates,
  resetExchangeRates,
} from '@/constants/exchangeRates';

/**
 * GBP conversion: fetched once, cached, and — the rule that matters — a price
 * in a currency we never got a real rate for comes back `undefined`, never a
 * guess and never the original number silently mislabelled as GBP.
 */

const realFetch = global.fetch;

function stubFetch(impl: () => { status?: number; body?: unknown }) {
  global.fetch = jest.fn(async () => {
    const { status = 200, body = {} } = impl();
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as unknown as Response;
  }) as unknown as typeof fetch;
}

beforeEach(() => resetExchangeRates());
afterAll(() => {
  global.fetch = realFetch;
});

describe('before any rate is fetched', () => {
  it('converts nothing except GBP itself', () => {
    expect(exchangeRatesReady()).toBe(false);
    expect(convertToGBPMinor(5500, 'USD')).toBeUndefined();
    expect(convertToGBPMinor(5500, 'GBP')).toBe(5500);
  });
});

describe('after a successful fetch', () => {
  it('converts a foreign-currency amount using the real rate', async () => {
    stubFetch(() => ({ body: { rates: { USD: 1.323442, AUD: 1.895447, EUR: 1.181336, GBP: 1 } } }));
    await hydrateExchangeRates();

    expect(exchangeRatesReady()).toBe(true);
    // $55.00 at 1.323442 USD/GBP -> £41.56-ish.
    expect(convertToGBPMinor(5500, 'USD')).toBe(Math.round(5500 / 1.323442));
    expect(convertToGBPMinor(5500, 'usd')).toBe(Math.round(5500 / 1.323442)); // case-insensitive
  });

  it('still converts GBP as a pure passthrough', async () => {
    stubFetch(() => ({ body: { rates: { USD: 1.3, GBP: 1 } } }));
    await hydrateExchangeRates();
    expect(convertToGBPMinor(1999, 'GBP')).toBe(1999);
  });

  it('does not re-fetch on a second call within the cache window', async () => {
    let calls = 0;
    stubFetch(() => {
      calls++;
      return { body: { rates: { USD: 1.3, GBP: 1 } } };
    });
    await hydrateExchangeRates();
    await hydrateExchangeRates();
    expect(calls).toBe(1);
  });

  it('de-duplicates concurrent hydrate calls into one fetch', async () => {
    let calls = 0;
    stubFetch(() => {
      calls++;
      return { body: { rates: { USD: 1.3, GBP: 1 } } };
    });
    await Promise.all([hydrateExchangeRates(), hydrateExchangeRates(), hydrateExchangeRates()]);
    expect(calls).toBe(1);
  });
});

describe('a currency with no rate in the response', () => {
  it('stays unconvertible rather than falling back to the raw amount', async () => {
    stubFetch(() => ({ body: { rates: { USD: 1.3, GBP: 1 } } })); // no AUD
    await hydrateExchangeRates();
    expect(convertToGBPMinor(3000, 'AUD')).toBeUndefined();
  });
});

describe('a failed fetch', () => {
  it('leaves conversion unavailable, never throws', async () => {
    stubFetch(() => ({ status: 500 }));
    await expect(hydrateExchangeRates()).resolves.toBeUndefined();
    expect(exchangeRatesReady()).toBe(false);
    expect(convertToGBPMinor(5500, 'USD')).toBeUndefined();
  });

  it('survives a network error outright', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(hydrateExchangeRates()).resolves.toBeUndefined();
    expect(exchangeRatesReady()).toBe(false);
  });

  it('survives a response with no rates object', async () => {
    stubFetch(() => ({ body: { result: 'success' } }));
    await hydrateExchangeRates();
    expect(exchangeRatesReady()).toBe(false);
  });
});
