import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SHOPIFY_STORES } from '../../constants/catalog/live/stores.ts';
import { refreshPinned } from '../src/catalog/ingest.ts';
import { loadPinned } from '../src/catalog/pinned.ts';
import { MemoryRepository } from '../src/catalog/repository.ts';
import { fromProductJs, normalizeShopifyProduct, shopifySource } from '../src/catalog/sources/shopify.ts';
import type { CatalogSource } from '../src/catalog/types.ts';
import { cannedFetch, rawProduct, STORE } from './helpers.ts';

const AT = new Date('2026-10-25T12:00:00Z');

/** A products/<handle>.js body: prices in cents, images as bare (protocol-relative) URLs, `type`. */
const productJs = {
  id: 77,
  title: 'Bel Air Shorts',
  handle: 'bel-air-shorts',
  type: 'Shorts',
  tags: ['womens'],
  created_at: '2026-06-01T00:00:00Z',
  options: [{ name: 'Size', values: ['XS', 'S'] }],
  variants: [
    { price: 5500, compare_at_price: 7000, available: true, option1: 'XS' },
    { price: 5500, compare_at_price: null, available: false, option1: 'S' },
  ],
  images: ['//cdn.example/shorts.jpg'],
};

test('a product read from its own page normalises the same way as the shop-wide list', () => {
  const p = normalizeShopifyProduct(fromProductJs(productJs), STORE, AT)!;
  assert.equal(p.id, 'test.example:77');
  assert.equal(p.priceMinor, 5500);
  assert.equal(p.wasPriceMinor, 7000);
  assert.deepEqual(p.sizesInStock, ['XS']);
  assert.equal(p.image, 'https://cdn.example/shorts.jpg');
  assert.equal(p.category, 'jeans'); // shorts sit in the app's bottoms bucket
});

test('source.one reads a single product page, and says null when the shop no longer has it', async () => {
  const { fetch, urls } = cannedFetch([{ body: productJs }, { status: 404 }]);
  const source = shopifySource({ pageDelayMs: 0, maxPages: 1, fetch, sleep: async () => {} });
  assert.equal((await source.one!(STORE, 'bel-air-shorts', AT))?.title, 'Bel Air Shorts');
  assert.equal(await source.one!(STORE, 'gone', AT), null);
  assert.equal(urls[0], 'https://test.example/products/bel-air-shorts.js');
});

test('after a refresh, only the picks it did not reach are re-read on their own', async () => {
  const repo = new MemoryRepository();
  const since = new Date('2026-10-25T10:00:00Z');
  await repo.upsert([normalizeShopifyProduct(rawProduct(1), STORE, new Date('2026-10-25T11:00:00Z'))!]); // reached this run
  const asked: string[] = [];
  const source: CatalogSource = {
    id: 'test',
    async *pages() {},
    async one(store, handle, at) {
      asked.push(handle);
      return normalizeShopifyProduct(fromProductJs({ ...productJs, id: 2, handle }), store, at);
    },
  };
  await refreshPinned(repo, source, [
    { id: 'test.example:1', store: STORE, handle: 'linen-shirt-1' },
    { id: 'test.example:2', store: STORE, handle: 'missed-piece' },
  ], since);
  assert.deepEqual(asked, ['missed-piece']);
  assert.ok(await repo.get('test.example:2'));
});

test('the website list always includes the picks, whatever the per-shop limit', async () => {
  const repo = new MemoryRepository();
  await repo.upsert([1, 2, 3].map((i) => normalizeShopifyProduct(rawProduct(i, { created_at: `2026-0${i}-01T00:00:00Z` }), STORE, AT)!));
  const newestOnly = await repo.listAll(1);
  assert.deepEqual(newestOnly.map((p) => p.id), ['test.example:3']);
  const withPick = await repo.listAll(1, ['test.example:1']);
  assert.deepEqual(withPick.map((p) => p.id).sort(), ['test.example:1', 'test.example:3']);
});

test('reads the home page\'s picks from the shared showcase file', () => {
  const pinned = loadPinned();
  assert.equal(pinned.length, 6);
  for (const p of pinned) {
    assert.ok(SHOPIFY_STORES.includes(p.store));
    assert.match(p.id, /^[a-z0-9.-]+:\d+$/);
    assert.ok(p.handle.length > 0);
  }
});
