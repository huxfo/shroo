import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ingestAll } from '../src/catalog/ingest.ts';
import { MemoryRepository } from '../src/catalog/repository.ts';
import { SourceCapped, SourceThrottled, type CatalogSource } from '../src/catalog/types.ts';
import { normalizeShopifyProduct } from '../src/catalog/sources/shopify.ts';
import { rawProduct, STORE } from './helpers.ts';

function sourceOf(ids: number[], opts: { throttleAfterFirstPage?: boolean } = {}): CatalogSource {
  return {
    id: 'test',
    async *pages(store, at) {
      yield ids.map((id) => normalizeShopifyProduct(rawProduct(id), store, at)!);
      if (opts.throttleAfterFirstPage) throw new SourceThrottled(store.retailerId);
    },
  };
}

test('a complete refresh saves products and delists what the shop no longer lists', async () => {
  const repo = new MemoryRepository();
  await ingestAll(repo, sourceOf([1, 2, 3]), { stores: [STORE], now: () => new Date('2026-10-01T00:00:00Z') });
  const summary = await ingestAll(repo, sourceOf([1, 2]), { stores: [STORE], now: () => new Date('2026-10-02T00:00:00Z') });
  assert.equal(summary![0].status, 'complete');
  assert.equal(summary![0].delisted, 1);
  assert.deepEqual((await repo.listAll()).map((p) => p.id).sort(), ['test.example:1', 'test.example:2']);
});

test('a throttled refresh keeps what it read and delists nothing', async () => {
  const repo = new MemoryRepository();
  await ingestAll(repo, sourceOf([1, 2, 3]), { stores: [STORE], now: () => new Date('2026-10-01T00:00:00Z') });
  const summary = await ingestAll(repo, sourceOf([1], { throttleAfterFirstPage: true }), { stores: [STORE], now: () => new Date('2026-10-02T00:00:00Z') });
  assert.equal(summary![0].status, 'throttled');
  assert.equal(summary![0].delisted, 0);
  assert.equal((await repo.listAll()).length, 3);
  assert.equal(repo.runs.at(-1)!.status, 'throttled');
});

test('a capped refresh (more pages than the limit) delists nothing', async () => {
  const repo = new MemoryRepository();
  await ingestAll(repo, sourceOf([1, 2, 3]), { stores: [STORE], now: () => new Date('2026-10-01T00:00:00Z') });
  const capped: CatalogSource = {
    id: 'test',
    async *pages(store, at) {
      yield [normalizeShopifyProduct(rawProduct(1), store, at)!];
      throw new SourceCapped(store.retailerId, 1);
    },
  };
  const summary = await ingestAll(repo, capped, { stores: [STORE], now: () => new Date('2026-10-02T00:00:00Z') });
  assert.equal(summary![0].status, 'capped');
  assert.equal(summary![0].delisted, 0);
  assert.equal((await repo.listAll()).length, 3);
});

test('runs left unfinished by a crashed refresh are marked interrupted by the next one', async () => {
  const repo = new MemoryRepository();
  await repo.startRun({ source: 'test', retailerId: STORE.retailerId, startedAt: new Date('2026-10-01T00:00:00Z') }); // never finished
  await ingestAll(repo, sourceOf([1]), { stores: [STORE] });
  assert.equal(repo.runs[0].status, 'interrupted');
  assert.equal(repo.runs[1].status, 'complete');
});

test('only one refresh runs at a time', async () => {
  const repo = new MemoryRepository();
  let release!: () => void;
  const slow: CatalogSource = {
    id: 'slow',
    async *pages() {
      await new Promise<void>((r) => (release = r));
    },
  };
  const first = ingestAll(repo, slow, { stores: [STORE] });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(await ingestAll(repo, sourceOf([1]), { stores: [STORE] }), undefined);
  release();
  assert.ok(await first);
});
