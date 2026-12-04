import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { gunzipSync } from 'node:zlib';

import { MemoryRepository } from '../src/catalog/repository.ts';
import { normalizeShopifyProduct } from '../src/catalog/sources/shopify.ts';
import { createApi } from '../src/http/server.ts';
import { rawProduct, STORE } from './helpers.ts';

const repo = new MemoryRepository();
const api = createApi({ repo, corsOrigins: ['https://shroo.uk'], rateLimit: 1000 });
let base = '';

before(async () => {
  const at = new Date('2026-10-25T12:00:00Z');
  await repo.upsert([
    normalizeShopifyProduct(rawProduct(1), STORE, at)!,
    normalizeShopifyProduct(rawProduct(2, { title: 'Black Mini Dress', product_type: 'Dresses', tags: ['womens'] }), STORE, at)!,
    normalizeShopifyProduct(rawProduct(3, { title: 'Baphomet Statue', product_type: 'Decor' }), STORE, at)!,
  ]);
  await new Promise<void>((r) => api.listen(0, r));
  base = `http://localhost:${(api.address() as AddressInfo).port}`;
});
after(() => api.close());

test('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});

test('GET /catalog/capture serves the app\'s product-list shape, compressed, with an ETag that answers 304', async () => {
  const res = await fetch(`${base}/catalog/capture`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(res.status, 200);
  const list = (await res.json()) as { id: string; name: string; price?: number; currency?: string }[];
  assert.deepEqual(list.map((p) => p.id).sort(), ['test.example:1', 'test.example:2']); // the statue is never served
  const shirt = list.find((p) => p.id === 'test.example:1')!;
  assert.equal(shirt.name, 'Linen Shirt 1');
  assert.equal(shirt.price, 40);
  assert.equal(shirt.currency, 'GBP');
  const again = await fetch(`${base}/catalog/capture`, { headers: { 'if-none-match': res.headers.get('etag')! } });
  assert.equal(again.status, 304);
});

test('the capture really is gzip on the wire', async () => {
  const http = await import('node:http');
  const body: Buffer = await new Promise((resolve) => {
    http.get(`${base}/catalog/capture`, { headers: { 'accept-encoding': 'gzip' } }, (res) => {
      assert.equal(res.headers['content-encoding'], 'gzip');
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
  });
  assert.ok(Array.isArray(JSON.parse(gunzipSync(body).toString())));
});

test('GET /catalog/products searches, filters and pages', async () => {
  const res = await fetch(`${base}/catalog/products?query=dress&page=1&limit=10`);
  const body = (await res.json()) as { products: { id: string; title: string }[]; total: number; page: number };
  assert.equal(body.total, 1);
  assert.equal(body.products[0].title, 'Black Mini Dress');
  const women = (await (await fetch(`${base}/catalog/products?gender=women`)).json()) as { total: number };
  assert.equal(women.total, 1);
  const bad = await fetch(`${base}/catalog/products?limit=500`);
  assert.equal(bad.status, 400);
});

test('GET /catalog/products/:id returns one product, 404 for unknown or hidden ones', async () => {
  const ok = await fetch(`${base}/catalog/products/${encodeURIComponent('test.example:1')}`);
  assert.equal(ok.status, 200);
  const p = (await ok.json()) as { sizesInStock: string[]; wearable?: boolean };
  assert.deepEqual(p.sizesInStock, ['M', 'L']);
  assert.equal(p.wearable, undefined);
  assert.equal((await fetch(`${base}/catalog/products/${encodeURIComponent('test.example:3')}`)).status, 404);
  assert.equal((await fetch(`${base}/catalog/products/nope`)).status, 404);
});

test('CORS: only listed origins are allowed', async () => {
  const yes = await fetch(`${base}/health`, { headers: { origin: 'https://shroo.uk' } });
  assert.equal(yes.headers.get('access-control-allow-origin'), 'https://shroo.uk');
  const no = await fetch(`${base}/health`, { headers: { origin: 'https://evil.example' } });
  assert.equal(no.headers.get('access-control-allow-origin'), null);
});

test('rate-limits a client that sends too many requests', async () => {
  const strict = createApi({ repo, corsOrigins: [], rateLimit: 2 });
  await new Promise<void>((r) => strict.listen(0, r));
  const url = `http://localhost:${(strict.address() as AddressInfo).port}/catalog/products`;
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await fetch(url)).status);
  strict.close();
  assert.deepEqual(codes, [200, 200, 429]);
});

test('only GET is allowed', async () => {
  assert.equal((await fetch(`${base}/catalog/products`, { method: 'POST' })).status, 405);
});
