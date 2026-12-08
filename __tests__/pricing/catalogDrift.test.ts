import {
  getCatalog,
  knownAvailability,
  setCatalog,
  unknownAvailability,
  type CatalogProvider,
  type Product,
} from '@/constants/catalog';
import { checkSavedItem, relativeDay, relativeTime } from '@/constants/catalogDrift';
import { makeProduct, makeWardrobeItem, TEST_CHECKED_AT } from '../helpers/factories';

/**
 * Drift on saved items: has the price moved, has the size gone, is it still
 * listed — and, just as importantly, *do we actually know*.
 *
 * The provider is stubbed so each case controls exactly what the "shop" says.
 * That's the point of the rewrite: drift used to be measured against a bundled
 * snapshot, where an unchecked item and an in-stock item were indistinguishable,
 * so `sizeGone: false` could mean either "still available" or "no idea".
 */

const SAVED_PRICE = '$30.00';

function stubCatalog(product: Product | undefined): CatalogProvider {
  return {
    info: { id: 'stub', kind: 'live', status: 'verified', label: 'stub', disclaimer: '' },
    browse: () => (product ? [product] : []),
    search: () => (product ? [product] : []),
    getProduct: (id) => (product && product.id === id ? product : undefined),
    listRetailers: () => [],
    getRetailer: (key) => ({ id: key, name: key, home: 'https://example.test', search: (q) => `https://example.test/s?q=${q}` }),
    reportProduct: () => {},
  };
}

const original = getCatalog();
afterAll(() => setCatalog(original));

describe('relativeDay', () => {
  const NOW = 1_700_000_000_000;
  const days = (n: number) => NOW - n * 86_400_000;

  it('formats recent gaps', () => {
    expect(relativeDay(NOW, NOW)).toBe('today');
    expect(relativeDay(days(0.5), NOW)).toBe('today');
    expect(relativeDay(days(1), NOW)).toBe('yesterday');
    expect(relativeDay(days(3), NOW)).toBe('3 days ago');
  });

  it('rolls up to months and years', () => {
    expect(relativeDay(days(60), NOW)).toBe('2 months ago');
    expect(relativeDay(days(400), NOW)).toBe('1 years ago');
  });

  it('never returns a negative / future gap', () => {
    expect(relativeDay(NOW + 100_000, NOW)).toBe('today');
  });
});

describe('relativeTime', () => {
  const NOW = 1_700_000_000_000;
  it('describes how long ago a check happened', () => {
    expect(relativeTime(NOW, NOW)).toBe('just now');
    expect(relativeTime(NOW - 5 * 60_000, NOW)).toBe('5 min ago');
    expect(relativeTime(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(relativeTime(NOW - 3 * 86_400_000, NOW)).toBe('3 days ago');
  });
});

describe('checkSavedItem — against a confirmed listing', () => {
  const product = makeProduct({
    id: 'cur:shop:1',
    price: SAVED_PRICE,
    availability: knownAvailability(['XS', 'S', 'M', 'L'], ['XS', 'S', 'M'], TEST_CHECKED_AT),
    verifiedAt: TEST_CHECKED_AT,
  });
  const saved = () => makeWardrobeItem({ ...product, wardrobes: ['Keep'], savedAt: 1 });

  beforeEach(() => setCatalog(stubCatalog(product)));

  it('an item that still matches has no flags', () => {
    const status = checkSavedItem({ ...saved(), size: 'M' });
    expect(status.checked).toBe(true);
    expect(status.linkOk).toBe(true);
    expect(status.notListed).toBe(false);
    expect(status.currentPrice).toBeUndefined();
    expect(status.sizeGone).toBe(false);
    expect(status.soldOut).toBe(false);
  });

  it('flags a broken link and offers a retailer-search fallback', () => {
    const status = checkSavedItem({ ...saved(), productUrl: 'not-a-url' });
    expect(status.linkOk).toBe(false);
    expect(status.fallbackUrl).toMatch(/^https?:\/\//);
  });

  it('flags a price that has moved since it was saved', () => {
    const status = checkSavedItem({ ...saved(), price: '$0.01' });
    expect(status.currentPrice).toBe(SAVED_PRICE);
  });

  it('flags a size the shop now reports sold out', () => {
    const status = checkSavedItem({ ...saved(), size: 'L' });
    expect(status.sizeGone).toBe(true);
  });

  it('does not flag a size that is still in stock', () => {
    expect(checkSavedItem({ ...saved(), size: 'S' }).sizeGone).toBe(false);
  });
});

describe('checkSavedItem — when nothing has been confirmed', () => {
  const unchecked = makeProduct({
    id: 'cur:shop:1',
    price: undefined,
    priceMinor: undefined,
    currency: undefined,
    verifiedAt: undefined,
    availability: unknownAvailability('not-checked', ['XS', 'S', 'M', 'L'], 1),
  });

  beforeEach(() => setCatalog(stubCatalog(unchecked)));

  it('says so rather than reporting "no drift"', () => {
    const status = checkSavedItem(makeWardrobeItem({ ...unchecked, price: SAVED_PRICE, size: 'L' }));
    expect(status.checked).toBe(false);
  });

  it('never claims a size is gone from an unchecked item', () => {
    // The bug this guards: an unknown size run used to be treated as fully
    // available, so a sold-out size read as in stock (and vice versa).
    const status = checkSavedItem(makeWardrobeItem({ ...unchecked, size: 'XXL', price: SAVED_PRICE }));
    expect(status.sizeGone).toBe(false);
    expect(status.soldOut).toBe(false);
  });

  it('never reports a price move it could not verify', () => {
    const status = checkSavedItem(makeWardrobeItem({ ...unchecked, price: '$0.01' }));
    expect(status.currentPrice).toBeUndefined();
  });
});

describe('checkSavedItem — when the shop has pulled the listing', () => {
  const delisted = makeProduct({
    id: 'cur:shop:1',
    price: undefined,
    verifiedAt: undefined,
    availability: unknownAvailability('delisted'),
  });

  it('flags it as no longer listed', () => {
    setCatalog(stubCatalog(delisted));
    const status = checkSavedItem(makeWardrobeItem({ ...delisted, price: SAVED_PRICE }));
    expect(status.notListed).toBe(true);
  });

  it('a product the catalogue cannot resolve at all is not claimed to be gone', () => {
    setCatalog(stubCatalog(undefined));
    const status = checkSavedItem(makeWardrobeItem({ id: 'local:1', productUrl: 'https://example.test/x' }));
    expect(status.notListed).toBe(false);
    expect(status.checked).toBe(false);
    expect(status.currentPrice).toBeUndefined();
    expect(status.sizeGone).toBe(false);
  });
});

describe('a fully sold-out listing', () => {
  it('reports soldOut once the shop has confirmed it', () => {
    const soldOut = makeProduct({
      id: 'cur:shop:1',
      availability: knownAvailability(['S', 'M'], [], TEST_CHECKED_AT),
      verifiedAt: TEST_CHECKED_AT,
    });
    setCatalog(stubCatalog(soldOut));
    const status = checkSavedItem(makeWardrobeItem({ ...soldOut, size: 'S' }));
    expect(status.soldOut).toBe(true);
    expect(status.sizeGone).toBe(true);
  });
});
