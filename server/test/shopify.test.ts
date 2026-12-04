import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decimalToMinor, normalizeShopifyProduct, shopifySource } from '../src/catalog/sources/shopify.ts';
import { SourceCapped, SourceThrottled } from '../src/catalog/types.ts';
import { cannedFetch, rawProduct, STORE } from './helpers.ts';

const AT = new Date('2026-10-25T12:00:00Z');

test('normalises a products.json entry: price, sale, sizes and real per-size stock', () => {
  const p = normalizeShopifyProduct(rawProduct(1), STORE, AT)!;
  assert.equal(p.id, 'test.example:1');
  assert.equal(p.url, 'https://test.example/products/linen-shirt-1');
  assert.equal(p.priceMinor, 4000);
  assert.equal(p.wasPriceMinor, 5000);
  assert.equal(p.currency, 'GBP');
  assert.deepEqual(p.sizes, ['S', 'M', 'L']);
  assert.deepEqual(p.sizesInStock, ['M', 'L']);
  assert.equal(p.inStock, true);
  assert.equal(p.gender, 'men');
  assert.equal(p.category, 'top');
  assert.equal(p.wearable, true);
  assert.equal(p.lastCheckedAt, AT.toISOString());
});

test('stock stays unknown when the shop does not say — never guessed', () => {
  const p = normalizeShopifyProduct(rawProduct(2, { variants: [{ price: '10.00', option1: 'S' }] }), STORE, AT)!;
  assert.equal(p.sizesInStock, null);
  assert.equal(p.inStock, null);
});

test('flags what the app never shows (occult imagery, homeware) as not wearable, and skips products with no image', () => {
  assert.equal(normalizeShopifyProduct(rawProduct(3, { title: 'Baphomet Statue' }), STORE, AT)!.wearable, false);
  assert.equal(normalizeShopifyProduct(rawProduct(4, { images: [] }), STORE, AT), null);
});

test('decimalToMinor is exact', () => {
  assert.equal(decimalToMinor('29.99'), 2999);
  assert.equal(decimalToMinor('5'), 500);
  assert.equal(decimalToMinor('0.1'), 10);
  assert.equal(decimalToMinor('abc'), undefined);
});

test('reads page by page, pausing between pages, until an empty page — a short page is not the end', async () => {
  const full = Array.from({ length: 248 }, (_, i) => rawProduct(i + 1));
  const { fetch, urls } = cannedFetch([{ body: { products: full } }, { body: { products: [rawProduct(999)] } }, { body: { products: [] } }]);
  const sleeps: number[] = [];
  const source = shopifySource({ pageDelayMs: 4000, maxPages: 10, fetch, sleep: async (ms) => void sleeps.push(ms) });
  const pages: number[] = [];
  for await (const page of source.pages(STORE, AT)) pages.push(page.length);
  assert.deepEqual(pages, [248, 1]);
  assert.equal(urls.length, 3);
  assert.match(urls[1], /products\.json\?limit=250&page=2$/);
  assert.deepEqual(sleeps, [4000, 4000]);
});

test('a shop with more pages than the limit is reported as capped, not complete', async () => {
  const page = { body: { products: [rawProduct(1)] } };
  const { fetch } = cannedFetch([page, page, page]);
  const source = shopifySource({ pageDelayMs: 0, maxPages: 2, fetch, sleep: async () => {} });
  await assert.rejects(async () => {
    for await (const _ of source.pages(STORE, AT)) void _;
  }, SourceCapped);
});

test('on a 429 it waits as long as the shop asks, then retries the same page', async () => {
  const { fetch, urls } = cannedFetch([{ status: 429, retryAfter: '60' }, { body: { products: [rawProduct(1)] } }, { body: { products: [] } }]);
  const sleeps: number[] = [];
  const source = shopifySource({ pageDelayMs: 0, maxPages: 5, fetch, sleep: async (ms) => void sleeps.push(ms) });
  const got = [];
  for await (const page of source.pages(STORE, AT)) got.push(...page);
  assert.equal(got.length, 1);
  assert.equal(sleeps[0], 60_000); // then the normal between-pages pause
  assert.equal(urls[0], urls[1]);
});

test('gives up with SourceThrottled when the shop keeps refusing', async () => {
  const { fetch } = cannedFetch(Array.from({ length: 4 }, () => ({ status: 429, retryAfter: '60' })));
  const source = shopifySource({ pageDelayMs: 0, maxPages: 5, fetch, sleep: async () => {} });
  await assert.rejects(async () => {
    for await (const _ of source.pages(STORE, AT)) void _;
  }, SourceThrottled);
});

test('retries a page after a timeout or network error, then carries on', async () => {
  let calls = 0;
  const flaky = (async () => {
    calls++;
    if (calls <= 2) throw new Error('The operation was aborted due to timeout');
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ products: calls === 3 ? [rawProduct(1)] : [] }) } as unknown as Response;
  }) as typeof fetch;
  const sleeps: number[] = [];
  const source = shopifySource({ pageDelayMs: 0, maxPages: 5, fetch: flaky, sleep: async (ms) => void sleeps.push(ms) });
  const got = [];
  for await (const page of source.pages(STORE, AT)) got.push(...page);
  assert.equal(got.length, 1);
  assert.deepEqual(sleeps.slice(0, 2), [10_000, 30_000]);
});

test('gives up on the shop after repeated network errors', async () => {
  const dead = (async () => {
    throw new Error('fetch failed');
  }) as typeof fetch;
  const source = shopifySource({ pageDelayMs: 0, maxPages: 5, fetch: dead, sleep: async () => {} });
  await assert.rejects(async () => {
    for await (const _ of source.pages(STORE, AT)) void _;
  }, /fetch failed/);
});

