import {
  browseProducts,
  getCatalog,
  getCatalogProduct,
  getRetailer,
  listRetailers,
  resolveProduct,
  searchProducts,
  setCatalog,
} from '@/constants/catalog';
import type { CatalogProvider } from '@/constants/catalog';
import { setErrorSink } from '@/constants/errorReporting';
import { captureConsole } from '../helpers/storage';

/**
 * A misbehaving catalog provider must never crash a screen. Every boundary
 * function catches, reports, and returns a safe fallback ([] / undefined) — the
 * discover feed turns an empty browse into its "catalog unavailable" state.
 */

const explode = (): never => {
  throw new Error('provider is on fire');
};

const brokenProvider: CatalogProvider = {
  info: { id: 'broken', kind: 'demo', status: 'verified', label: 'Broken', disclaimer: '' },
  browse: explode,
  search: explode,
  getProduct: explode,
  listRetailers: explode,
  getRetailer: explode,
  reportProduct: explode,
};

describe('catalog boundary with a throwing provider', () => {
  let sink: jest.Mock;
  let con: ReturnType<typeof captureConsole>;
  const original = getCatalog();

  beforeEach(() => {
    con = captureConsole();
    sink = jest.fn();
    setErrorSink(sink);
    setCatalog(brokenProvider);
  });
  afterEach(() => {
    setCatalog(original);
    setErrorSink(null);
    con.restore();
  });

  it('browseProducts returns [] and reports', () => {
    expect(browseProducts()).toEqual([]);
    expect(sink).toHaveBeenCalled();
    expect(sink.mock.calls[0][1].scope).toBe('catalog');
  });

  it('searchProducts returns []', () => {
    expect(searchProducts('dress')).toEqual([]);
  });

  it('resolveProduct / getCatalogProduct return undefined', () => {
    expect(resolveProduct('cur:1')).toBeUndefined();
    expect(getCatalogProduct('cur:1')).toBeUndefined();
  });

  it('listRetailers / getRetailer degrade safely', () => {
    expect(listRetailers()).toEqual([]);
    expect(getRetailer('Zara')).toBeUndefined();
  });

  it('never lets the throw escape', () => {
    expect(() => {
      browseProducts();
      searchProducts('x');
      resolveProduct('y');
      listRetailers();
    }).not.toThrow();
  });
});

describe('after restoring the real provider', () => {
  it('works normally again', () => {
    expect(browseProducts().length).toBeGreaterThan(0);
  });
});
