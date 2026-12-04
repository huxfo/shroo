import { browseProducts, liveCatalog, searchProducts, setCatalog } from '@/constants/catalog';
import { indexEntries } from '@/constants/catalog/live/index';

/**
 * Browse and search over the live provider's discovery index.
 *
 * These run entirely offline. The index is built from the bundled capture
 * (titles, handles, images), and the provider's synchronous methods are a cache
 * read by design — they never touch the network, which is exactly why they're
 * testable like this. Assertions check *behaviour* (matches the query, capped,
 * stable order) rather than counts or URLs, which change when the index is
 * refreshed.
 *
 * The important assertion is the last block: nothing that comes back from the
 * index claims a price or any stock, because nothing has been checked yet.
 */

const ids = (list: { id: string }[]) => list.map((p) => p.id);

beforeAll(() => setCatalog(liveCatalog));

describe('browse', () => {
  it('returns a non-empty, capped list of products', () => {
    const list = browseProducts();
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(160);
    expect(list.every((p) => p.kind === 'product')).toBe(true);
  });

  it('is deterministic — same order every call', () => {
    expect(ids(browseProducts())).toEqual(ids(browseProducts()));
  });

  it('never yields a product without an http(s) link', () => {
    for (const p of browseProducts()) expect(p.productUrl).toMatch(/^https?:\/\//);
  });

  it('respects the limit option', () => {
    expect(browseProducts({ limit: 5 }).length).toBeLessThanOrEqual(5);
  });
});

describe('search', () => {
  it('returns only products matching the query term', () => {
    // Matches the title, the brand, or the retailer's own category (see the next
    // test) — `productType` drives ranking but isn't on the returned `Product`
    // (it's cosmetic, used only for the icon), so the category check here goes
    // back to the index entry rather than the hit itself.
    const byId = new Map(indexEntries().map((e) => [e.id, e]));
    const hits = searchProducts('blazer');
    expect(hits.length).toBeGreaterThan(0);
    for (const p of hits) {
      const entry = byId.get(p.id);
      const hay = `${p.title} ${p.brand} ${entry?.productType ?? ''}`.toLowerCase();
      expect(hay).toContain('blazer');
    }
  });

  it('also matches the retailer’s own category, not just the title', () => {
    // A gown filed under "Dresses" should come back for "dress" even though the
    // word never appears in its title — the index keeps `product_type`.
    const hits = searchProducts('dress');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((p) => !p.title.toLowerCase().includes('dress'))).toBe(true);
  });

  it('ignores stop words ("the", "a", "for", "with"…)', () => {
    expect(ids(searchProducts('a dress for the'))).toEqual(ids(searchProducts('dress')));
  });

  it('ignores single-character terms', () => {
    expect(ids(searchProducts('dress x'))).toEqual(ids(searchProducts('dress')));
  });

  it('ranks multi-term matches above single-term matches', () => {
    const results = searchProducts('black dress');
    const score = (p: { title: string; brand: string }) => {
      const hay = `${p.title} ${p.brand}`.toLowerCase();
      return (hay.includes('black') ? 1 : 0) + (hay.includes('dress') ? 1 : 0);
    };
    const scores = results.slice(0, 20).map(score);
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
  });

  it('an empty query falls back to browse', () => {
    expect(ids(searchProducts(''))).toEqual(ids(browseProducts()));
    expect(ids(searchProducts('   '))).toEqual(ids(browseProducts()));
  });

  it('a no-match query returns nothing, not a random grab-bag standing in for a match', () => {
    const hits = searchProducts('zzzznotarealgarment');
    expect(Array.isArray(hits)).toBe(true);
    expect(hits).toEqual([]);
  });

  it('is deterministic', () => {
    expect(ids(searchProducts('blazer'))).toEqual(ids(searchProducts('blazer')));
  });

  it('respects the limit option', () => {
    expect(searchProducts('top', { limit: 3 }).length).toBeLessThanOrEqual(3);
  });
});

describe('an unchecked product claims nothing', () => {
  it('carries no price and no availability until a shop is asked', () => {
    for (const p of browseProducts({ limit: 40 })) {
      expect(p.price).toBeUndefined();
      expect(p.priceMinor).toBeUndefined();
      expect(p.currency).toBeUndefined();
      expect(p.wasPrice).toBeUndefined();
      expect(p.verifiedAt).toBeUndefined();
      expect(p.availability.known).toBe(false);
    }
  });

  it('never reports a size as in stock', () => {
    for (const p of browseProducts({ limit: 40 })) {
      // The old snapshot transform filled this in with the whole size run.
      expect(p.availability.known).toBe(false);
      if (!p.availability.known) expect(p.availability.reason).toBe('not-checked');
    }
  });

  it('only indexes retailers that have a readable live source', () => {
    const brands = new Set(browseProducts().map((p) => p.brand));
    // H&M is in the capture but publishes nothing we can read — see live/index.ts.
    expect(brands.has('H&M')).toBe(false);
    expect(brands.size).toBeGreaterThan(1);
  });
});
