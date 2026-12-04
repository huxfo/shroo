import {
  browseProducts,
  getCatalogProduct,
  registerProductSource,
  resolveProduct,
  unwrapId,
} from '@/constants/catalog';
import { makeProduct } from '../helpers/factories';

/** Product lookup by id — the demo provider, id unwrapping, supplementary sources. */

const aRealId = () => browseProducts()[0].id;

describe('unwrapId', () => {
  it('strips a tag: wrapper down to the catalogue id', () => {
    expect(unwrapId('tag:olive.knits:2:cur:edikted.com:123')).toBe('cur:edikted.com:123');
  });

  it('leaves a plain id untouched', () => {
    expect(unwrapId('cur:edikted.com:123')).toBe('cur:edikted.com:123');
    expect(unwrapId('zara:99')).toBe('zara:99');
  });
});

describe('resolveProduct', () => {
  it('finds a product that is in the browse catalogue', () => {
    const id = aRealId();
    const p = resolveProduct(id);
    expect(p).toBeDefined();
    expect(p!.id).toBe(id);
  });

  it('returns undefined for empty / unknown ids', () => {
    expect(resolveProduct(undefined)).toBeUndefined();
    expect(resolveProduct(null)).toBeUndefined();
    expect(resolveProduct('')).toBeUndefined();
    expect(resolveProduct('cur:definitely-not-a-real-id')).toBeUndefined();
  });

  it('resolves a tag:-wrapped id but keeps the wrapper id on the result', () => {
    const realId = aRealId();
    const wrapped = `tag:someone:0:${realId}`;
    const p = resolveProduct(wrapped);
    expect(p).toBeDefined();
    expect(p!.id).toBe(wrapped);
    expect(p!.title).toBe(resolveProduct(realId)!.title);
  });
});

describe('supplementary product sources', () => {
  it('resolveProduct falls back to a registered source; getCatalogProduct does not', () => {
    const extra = makeProduct({ id: 'wardrobe-only:1', title: 'a saved-only piece' });
    const unregister = registerProductSource((id) => (id === extra.id ? extra : undefined));

    try {
      expect(resolveProduct('wardrobe-only:1')?.title).toBe('a saved-only piece');
      // catalogue-only lookup must ignore the wardrobe, or every saved item reads as "still listed"
      expect(getCatalogProduct('wardrobe-only:1')).toBeUndefined();
    } finally {
      unregister();
    }

    expect(resolveProduct('wardrobe-only:1')).toBeUndefined();
  });

  it('unregister only removes its own source', () => {
    const a = makeProduct({ id: 'src-a:1' });
    const b = makeProduct({ id: 'src-b:1' });
    const offA = registerProductSource((id) => (id === 'src-a:1' ? a : undefined));
    const offB = registerProductSource((id) => (id === 'src-b:1' ? b : undefined));

    offA();
    expect(resolveProduct('src-a:1')).toBeUndefined();
    expect(resolveProduct('src-b:1')).toBeDefined();
    offB();
    expect(resolveProduct('src-b:1')).toBeUndefined();
  });
});

describe('getCatalogProduct', () => {
  it('round-trips a real catalogue id', () => {
    const id = aRealId();
    expect(getCatalogProduct(id)?.id).toBe(id);
  });

  it('unwraps a tag: id before looking up', () => {
    const id = aRealId();
    expect(getCatalogProduct(`tag:x:1:${id}`)?.id).toBe(id);
  });
});
