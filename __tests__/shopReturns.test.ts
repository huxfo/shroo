import { ALL_SHOPIFY_STORES } from '@/constants/catalog/live/stores';
import { SHOP_RETURNS } from '@/constants/shopReturns';

describe('shop returns lines', () => {
  const known = new Set(ALL_SHOPIFY_STORES.map((s) => s.retailerId));

  it.each(Object.entries(SHOP_RETURNS))('%s is a known shop with a short line and its own policy page', (id, r) => {
    expect(known.has(id)).toBe(true);
    expect(r.line.length).toBeLessThanOrEqual(70);
    expect(r.line[0]).toBe(r.line[0].toLowerCase());
    expect(r.source).toMatch(/^https:\/\/[^\s]+$/);
  });
});
