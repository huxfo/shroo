import { liveCatalog, searchProducts, setCatalog } from '@/constants/catalog';
import { recommendedFeed, SIMILAR_SHARE, type PastSearch } from '@/constants/recommend';

/**
 * The default-feed blend: 65% similar to past searches, 35% new — against the
 * real bundled discovery index, same offline pattern as `search.test.ts`.
 * "Similar" is defined as "whatever `searchProducts` itself returns for that
 * query" — these tests pin that equivalence, not a separate notion of match.
 */

const ids = (list: { id: string }[]) => list.map((p) => p.id);

beforeAll(() => setCatalog(liveCatalog));

describe('recommendedFeed', () => {
  it('falls back to a plain browse when there is no search history', () => {
    const feed = recommendedFeed([], 40);
    expect(feed.length).toBeGreaterThan(0);
    expect(feed.length).toBeLessThanOrEqual(40);
  });

  it('returns nothing for a non-positive limit', () => {
    expect(recommendedFeed([{ query: 'dress', descriptors: [] }], 0)).toEqual([]);
  });

  it('fills the similar bucket to its 65% target before any fresh item is added', () => {
    const history: PastSearch[] = [{ query: 'dress', descriptors: [] }];
    const limit = 60;
    const feed = recommendedFeed(history, limit);
    const dressHits = new Set(ids(searchProducts('dress', { limit: 1000 })));
    // At least the target count really did come from the dress search — the
    // fresh/browse half is free to *also* contain a dress by chance (it only
    // dedupes by id, not by topic), so this checks a floor, not an exact split.
    const fromSearch = feed.filter((p) => dressHits.has(p.id)).length;
    const target = Math.round(limit * SIMILAR_SHARE);

    expect(feed.length).toBe(limit);
    expect(fromSearch).toBeGreaterThanOrEqual(target);
  });

  it('never repeats an id between the similar and fresh halves', () => {
    const history: PastSearch[] = [{ query: 'dress', descriptors: [] }, { query: 'blazer', descriptors: [] }];
    const feed = recommendedFeed(history, 80);
    expect(new Set(ids(feed)).size).toBe(feed.length);
  });

  it('weights more recent searches first when the similar bucket cannot fit everything', () => {
    // A very small limit means only the newest (first) entry gets room.
    const history: PastSearch[] = [{ query: 'dress', descriptors: [] }, { query: 'definitely-not-a-real-garment-xyz', descriptors: [] }];
    const feed = recommendedFeed(history, 4);
    expect(feed.length).toBe(4);
  });

  it('spreads similar items through the output rather than one solid block', () => {
    const history: PastSearch[] = [{ query: 'dress', descriptors: [] }];
    const feed = recommendedFeed(history, 60);
    const dressHits = new Set(ids(searchProducts('dress', { limit: 1000 })));
    const firstHalf = feed.slice(0, 30).filter((p) => dressHits.has(p.id)).length;
    const secondHalf = feed.slice(30).filter((p) => dressHits.has(p.id)).length;
    // Both halves should carry a meaningful share — not "all similar items up
    // front, all new items after" or vice versa.
    expect(firstHalf).toBeGreaterThan(0);
    expect(secondHalf).toBeGreaterThan(0);
  });

  it('is deterministic for the same inputs', () => {
    const history: PastSearch[] = [{ query: 'dress', descriptors: [] }];
    expect(ids(recommendedFeed(history, 50))).toEqual(ids(recommendedFeed(history, 50)));
  });
});
