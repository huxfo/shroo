import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

import { MemoryRepository } from '../src/catalog/repository.ts';
import { createApi } from '../src/http/server.ts';

const calls: string[] = [];
const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  calls.push(url);
  if (url.includes('/products/gone.js')) return new Response('not found', { status: 404 });
  return new Response(JSON.stringify({ id: 1, handle: 'dress', price: 4500 }), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const api = createApi({ repo: new MemoryRepository(), corsOrigins: ['https://shroo.uk'], rateLimit: 1000, fetchImpl: fakeFetch });
let base = '';
before(async () => {
  await new Promise<void>((r) => api.listen(0, r));
  base = `http://localhost:${(api.address() as AddressInfo).port}`;
});
after(() => api.close());

test('GET /live/<domain>/<handle> reads the shop once, then answers from cache', async () => {
  const first = await fetch(`${base}/live/www.ohpolly.com/dress`);
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { id: 1, handle: 'dress', price: 4500 });
  const second = await fetch(`${base}/live/www.ohpolly.com/dress`);
  assert.equal(second.status, 200);
  assert.equal(calls.filter((c) => c === 'https://www.ohpolly.com/products/dress.js').length, 1);
});

test('a product the shop no longer has is a 404', async () => {
  const res = await fetch(`${base}/live/www.ohpolly.com/gone`);
  assert.equal(res.status, 404);
});

test('refuses shops Shroo does not show', async () => {
  const overseas = await fetch(`${base}/live/us.princesspolly.com/dress`);
  assert.equal(overseas.status, 400);
  const random = await fetch(`${base}/live/evil.example/dress`);
  assert.equal(random.status, 400);
  assert.ok(!calls.some((c) => c.includes('princesspolly') || c.includes('evil.example')));
});
