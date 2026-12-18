// Cart links here are the older /cart kind: no shop has a buy-link endpoint in
// these tests, whatever the nightly refresh has written (see buyLinks.test.ts).
jest.mock('@/constants/catalog/live/buyEndpoints.json', () => ({}));

import { cartLinkFor, liveCatalog, setCatalog, revalidateProduct, canVerifyRetailer } from '@/constants/catalog';
import { cacheReset } from '@/constants/catalog/live/cache';
import { indexEntries } from '@/constants/catalog/live/index';
import { resetHostTrust, resetNetworkState } from '@/constants/catalog/live/shopify';
import { resetExchangeRates } from '@/constants/exchangeRates';
import { formatMoney } from '@/constants/money';

import DETAIL from '../fixtures/shopifyDetail.json';

/**
 * The live provider end to end, with `fetch` stubbed by a recorded payload.
 *
 * What's being pinned down is the *transition*: a product starts with no price
 * and unknown availability, and only a successful retailer read is allowed to
 * give it either. A failed read must leave it unconfirmed rather than falling
 * back to anything.
 *
 * Every verified price now also depends on a real GBP rate being in hand
 * (`constants/exchangeRates.ts`) — `stubFetch` answers that call for every
 * test here so the scenario under test (the shop's own response) stays the
 * only thing each one actually varies.
 */

const realFetch = global.fetch;
const FX_RATES = { USD: 1.323442, AUD: 1.895447, EUR: 1.181336, GBP: 1 };

function stubFetch(impl: (url: string) => { status?: number; body?: unknown }) {
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('open.er-api.com')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ rates: FX_RATES }),
      } as unknown as Response;
    }
    const { status = 200, body = {} } = impl(url);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => null },
      json: async () => body,
    } as unknown as Response;
  }) as unknown as typeof fetch;
}

/** A recorded product, re-pointed at whichever indexed handle we're asking about. */
const detailFor = (handle: string) => ({ ...(DETAIL as Record<string, unknown>), handle });

beforeEach(() => {
  cacheReset();
  resetHostTrust();
  resetNetworkState();
  resetExchangeRates();
  setCatalog(liveCatalog);
});

afterEach(() => {
  // The cache coalesces writes behind a timer; drop it so Jest can exit.
  cacheReset();
});

afterAll(() => {
  global.fetch = realFetch;
});

describe('before anything is checked', () => {
  it('serves products with no price and unknown availability', () => {
    const [p] = liveCatalog.browse({ limit: 1 });
    expect(p.price).toBeUndefined();
    expect(p.verifiedAt).toBeUndefined();
    expect(p.availability.known).toBe(false);
  });

  it('only lists retailers it can actually read', () => {
    const ids = liveCatalog.listRetailers().map((r) => r.id);
    expect(ids).not.toContain('hm');
    expect(ids).not.toContain('zara');
    expect(ids).toContain('oi-polloi');
    // Fast-fashion shops were taken off Shroo.
    expect(ids).not.toContain('oh-polly');
    // Overseas storefronts are no longer shown (prices weren't UK prices).
    expect(ids).not.toContain('princess-polly');
  });

  it('reports which retailers are verifiable', () => {
    expect(canVerifyRetailer('oi-polloi')).toBe(true);
    expect(canVerifyRetailer('oh-polly')).toBe(false);
    expect(canVerifyRetailer('princess-polly')).toBe(false);
    expect(canVerifyRetailer('hm')).toBe(false);
  });
});

describe('newArrivals', () => {
  it('returns products sorted newest first by the shop’s own created_at', () => {
    const items = liveCatalog.newArrivals!({ limit: 50 });
    expect(items.length).toBeGreaterThan(0);

    const byId = new Map(indexEntries().map((e) => [e.id, e]));
    const dates = items.map((p) => byId.get(p.id)!.createdAt!);
    expect(dates.every((d) => Number.isFinite(d))).toBe(true);
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
    }
  });

  it('respects the limit', () => {
    expect(liveCatalog.newArrivals!({ limit: 7 })).toHaveLength(7);
  });

  it('never drops an item for its department — every dated entry is reachable', () => {
    const dated = indexEntries().filter((e) => e.createdAt !== undefined);
    const items = liveCatalog.newArrivals!({ limit: dated.length });
    // If a gender filter crept in, this would come back short.
    expect(items).toHaveLength(dated.length);
    const genders = new Set(items.map((p) => p.gender).filter(Boolean));
    expect(genders.has('women')).toBe(true);
    expect(genders.has('men')).toBe(true);
  });
});

describe('after a successful check', () => {
  it('fills in a real price and real per-size availability', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const p = result.product;
    expect(p.verifiedAt).toBeGreaterThan(0);
    expect(p.price).toMatch(/^[$£]\d+\.\d{2}$/);
    expect(p.availability.known).toBe(true);
    if (p.availability.known) expect(p.availability.sizesAll.length).toBeGreaterThan(0);

    // The structured amount a total actually sums — present, exact, and
    // consistent with the formatted string (which is derived from it).
    expect(Number.isInteger(p.priceMinor)).toBe(true);
    expect(typeof p.currency).toBe('string');
    expect(p.price).toBe(formatMoney(p.priceMinor!, p.currency!));
  });

  it('serves the verified copy from the cache on the next read', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));
    await revalidateProduct(entry.id);

    const p = liveCatalog.getProduct(entry.id)!;
    expect(p.price).toBeDefined();
    expect(p.verifiedAt).toBeDefined();
  });

  it('de-duplicates concurrent checks of the same product', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));

    await Promise.all([revalidateProduct(entry.id), revalidateProduct(entry.id), revalidateProduct(entry.id)]);
    const calls = (global.fetch as jest.Mock).mock.calls.map((c) => String(c[0]));
    // One product fetch (the thing under test) — the GBP rate fetch
    // alongside it (`constants/exchangeRates.ts`) dedupes on its own terms.
    expect(calls.filter((u) => !u.includes('open.er-api.com')).length).toBe(1);
  });
});

describe('after a failed check', () => {
  it('reports why, and does not invent a price', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ status: 500 }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('check-failed');

    const p = liveCatalog.getProduct(entry.id)!;
    expect(p.price).toBeUndefined();
    expect(p.availability.known).toBe(false);
  });

  it('marks a product the shop has pulled as delisted', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ status: 404 }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('delisted');

    const p = liveCatalog.getProduct(entry.id)!;
    expect(p.availability.known).toBe(false);
    if (!p.availability.known) expect(p.availability.reason).toBe('delisted');
  });

  it('reports no-live-source for an id it does not carry', async () => {
    const result = await revalidateProduct('cur:www2.hm.com:1324504014');
    expect(result.ok).toBe(false);
  });
});

describe('a sold-out reading is double-checked before anyone sees it', () => {
  type V = { available: boolean } & Record<string, unknown>;
  const base = DETAIL as Record<string, unknown> & { variants: V[] };
  /** The recorded product with only its first `inStock` variants buyable. */
  const withStock = (handle: string, inStock: number) => ({
    ...base,
    handle,
    available: inStock > 0,
    variants: base.variants.map((v, i) => ({ ...v, available: i < inStock })),
  });
  const productCalls = () => (global.fetch as jest.Mock).mock.calls.map((c) => String(c[0])).filter((u) => !u.includes('open.er-api.com'));
  /** Two products from the same shop: one to prove the shop reports stock honestly, one under test. */
  const sameShop = () => {
    const all = indexEntries();
    const first = all[0];
    const second = all.find((e) => e.store.domain === first.store.domain && e.id !== first.id)!;
    return { proof: first, entry: second };
  };

  it('trusts the fresh look when it finds stock the first reading missed', async () => {
    const { entry } = sameShop();
    stubFetch((url) => ({ body: withStock(entry.handle, url.includes('shroo=') ? base.variants.length : 1) }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.product.availability.known) throw new Error('expected a known reading');
    expect(result.product.availability.sizesInStock).toEqual(result.product.availability.sizesAll);
    // The second request skipped any cached copy.
    expect(productCalls().some((u) => u.includes('shroo='))).toBe(true);
  });

  it('shows a genuine sell-out once both looks agree', async () => {
    const { proof, entry } = sameShop();
    stubFetch(() => ({ body: withStock(proof.handle, base.variants.length) }));
    await revalidateProduct(proof.id);
    stubFetch(() => ({ body: withStock(entry.handle, 0) }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.product.availability.known && !result.product.availability.inStock).toBe(true);
  });

  it('says "couldn\'t confirm", never "sold out", when the second look fails', async () => {
    const { proof, entry } = sameShop();
    stubFetch(() => ({ body: withStock(proof.handle, base.variants.length) }));
    await revalidateProduct(proof.id);
    stubFetch((url) => (url.includes('shroo=') ? { status: 500 } : { body: withStock(entry.handle, 0) }));

    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.product.availability.known).toBe(false);
    if (!result.product.availability.known) expect(result.product.availability.reason).toBe('check-failed');
  });

  it('asks only once when everything is in stock', async () => {
    const { entry } = sameShop();
    stubFetch(() => ({ body: withStock(entry.handle, base.variants.length) }));
    await revalidateProduct(entry.id);
    expect(productCalls().length).toBe(1);
  });
});

describe('a stale verified copy', () => {
  it('is downgraded rather than served as current', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));
    await revalidateProduct(entry.id);

    const fresh = liveCatalog.getProduct(entry.id)!;
    expect(fresh.price).toBeDefined();

    // Jump past the freshness window.
    const realNow = Date.now;
    Date.now = () => realNow() + 60 * 60 * 1000;
    try {
      const stale = liveCatalog.getProduct(entry.id)!;
      expect(stale.price).toBeUndefined();
      expect(stale.priceMinor).toBeUndefined();
      expect(stale.currency).toBeUndefined();
      expect(stale.verifiedAt).toBeUndefined();
      expect(stale.availability.known).toBe(false);
      // The size run it last saw is kept, flagged as unconfirmed.
      if (!stale.availability.known) expect(stale.availability.sizesSeen?.length).toBeGreaterThan(0);
    } finally {
      Date.now = realNow;
    }
  });
});

describe('cartLinkFor — buying everything from one shop at once', () => {
  it('builds a real cart link for a verified product, using its actual variant id', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));
    const result = await revalidateProduct(entry.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.product;
    expect(product.size).toBeUndefined(); // revalidate doesn't pick a size — see below
    const withSize = { ...product, size: Object.keys(product.variantIdsBySize ?? {})[0] };
    const expectedVariantId = product.variantIdsBySize?.[withSize.size!];
    expect(expectedVariantId).toBeDefined();

    const link = cartLinkFor(entry.store.retailerId, [{ product: withSize, quantity: 2 }]);
    expect(link).toBeDefined();
    expect(link!.excluded).toEqual([]);
    expect(link!.url).toBe(`https://${entry.store.domain}/cart/${expectedVariantId}:2`);
  });

  it('combines multiple lines into one link, in the order given', async () => {
    const [a, b] = indexEntries().filter((e) => e.store.domain === indexEntries()[0].store.domain).slice(0, 2);
    stubFetch((url) => ({ body: detailFor(url.includes(a.handle) ? a.handle : b.handle) }));
    const [ra, rb] = await Promise.all([revalidateProduct(a.id), revalidateProduct(b.id)]);
    if (!ra.ok || !rb.ok) throw new Error('setup failed');

    const sizeA = Object.keys(ra.product.variantIdsBySize ?? {})[0];
    const sizeB = Object.keys(rb.product.variantIdsBySize ?? {})[0];
    const itemA = { ...ra.product, size: sizeA };
    const itemB = { ...rb.product, size: sizeB };

    const link = cartLinkFor(a.store.retailerId, [
      { product: itemA, quantity: 1 },
      { product: itemB, quantity: 3 },
    ]);
    expect(link!.excluded).toEqual([]);
    expect(link!.url).toBe(
      `https://${a.store.domain}/cart/${ra.product.variantIdsBySize![sizeA]}:1,${rb.product.variantIdsBySize![sizeB]}:3`,
    );
  });

  it('excludes a line with no confirmed variant id instead of silently dropping it from the total', async () => {
    const entry = indexEntries()[0];
    // Never verified — no variantIdsBySize at all.
    const unverified = liveCatalog.getProduct(entry.id)!;
    expect(unverified.variantIdsBySize).toBeUndefined();

    const link = cartLinkFor(entry.store.retailerId, [{ product: { ...unverified, size: 'M' }, quantity: 1 }]);
    expect(link).toBeUndefined(); // nothing could be resolved at all
  });

  it('excludes a line for the wrong size, but still returns a link for the lines that do resolve', async () => {
    const entry = indexEntries()[0];
    stubFetch(() => ({ body: detailFor(entry.handle) }));
    const result = await revalidateProduct(entry.id);
    if (!result.ok) throw new Error('setup failed');

    const goodSize = Object.keys(result.product.variantIdsBySize ?? {})[0];
    const good = { ...result.product, size: goodSize };
    const bad = { ...result.product, size: 'definitely-not-a-real-size' };

    const link = cartLinkFor(entry.store.retailerId, [
      { product: good, quantity: 1 },
      { product: bad, quantity: 1 },
    ]);
    expect(link).toBeDefined();
    expect(link!.excluded).toEqual([bad]);
    expect(link!.url).toBe(`https://${entry.store.domain}/cart/${result.product.variantIdsBySize![goodSize]}:1`);
  });

  it('excludes a line for a different retailer than asked for, rather than mixing shops into one link', async () => {
    const all = indexEntries();
    const ownEntry = all[0];
    const otherEntry = all.find((e) => e.store.domain !== ownEntry.store.domain)!;
    stubFetch((url) => ({ body: detailFor(url.includes(ownEntry.handle) ? ownEntry.handle : otherEntry.handle) }));
    const [own, other] = await Promise.all([revalidateProduct(ownEntry.id), revalidateProduct(otherEntry.id)]);
    if (!own.ok || !other.ok) throw new Error('setup failed');

    const ownSize = Object.keys(own.product.variantIdsBySize ?? {})[0];
    const otherSize = Object.keys(other.product.variantIdsBySize ?? {})[0];

    const link = cartLinkFor(ownEntry.store.retailerId, [
      { product: { ...own.product, size: ownSize }, quantity: 1 },
      { product: { ...other.product, size: otherSize }, quantity: 1 }, // wrong shop
    ]);
    expect(link!.excluded).toEqual([{ ...other.product, size: otherSize }]);
    expect(link!.url).toContain(ownEntry.store.domain);
    expect(link!.url).not.toContain(otherEntry.store.domain);
  });

  it('returns undefined for a retailer the provider does not know', () => {
    expect(cartLinkFor('not-a-real-retailer', [])).toBeUndefined();
  });

  it('a sizeless product resolves through its single variant id, no size needed', async () => {
    const entry = indexEntries()[0];
    // A single-variant product: one option named "Title" with the default value.
    const sizelessDetail = {
      ...detailFor(entry.handle),
      options: [{ name: 'Title', values: ['Default Title'] }],
      variants: [{ ...(DETAIL as any).variants[0], option1: 'Default Title', id: 999888777 }],
    };
    stubFetch(() => ({ body: sizelessDetail }));
    const result = await revalidateProduct(entry.id);
    if (!result.ok) throw new Error('setup failed');

    expect(result.product.singleVariantId).toBe(999888777);
    expect(result.product.variantIdsBySize).toBeUndefined();

    const link = cartLinkFor(entry.store.retailerId, [{ product: result.product, quantity: 1 }]);
    expect(link!.url).toBe(`https://${entry.store.domain}/cart/999888777:1`);
  });
});
