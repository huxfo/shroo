/**
 * The real SQL — migrations, upsert, search, delisting, the refresh lock —
 * run against real Postgres (PGlite: Postgres compiled to WebAssembly, so no
 * database server is needed to test). The same `PgRepository` the server uses
 * against Supabase.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import type pg from 'pg';

import { ingestAll } from '../src/catalog/ingest.ts';
import { PgRepository } from '../src/catalog/repository.ts';
import { normalizeShopifyProduct } from '../src/catalog/sources/shopify.ts';
import type { CatalogSource } from '../src/catalog/types.ts';
import { migrate } from '../src/db/migrate.ts';
import { rawProduct, STORE } from './helpers.ts';

const db = new PGlite();

/** Just enough of pg.Pool for the repository and migrations, backed by PGlite (one connection, run serially). */
function poolOver(lite: PGlite): pg.Pool {
  const query = async (text: string, params?: unknown[]) => {
    const res = params?.length ? await lite.query(text, params) : (await lite.exec(text)).at(-1) ?? { rows: [], affectedRows: 0 };
    return { rows: res.rows, rowCount: (res as { affectedRows?: number }).affectedRows ?? res.rows.length };
  };
  return { query, connect: async () => ({ query, release: () => {}, on: () => {}, off: () => {} }) } as unknown as pg.Pool;
}

const pool = poolOver(db);
const repo = new PgRepository(pool);
const at1 = new Date('2026-10-01T00:00:00Z');
const at2 = new Date('2026-10-02T00:00:00Z');

before(async () => {
  await migrate(pool, () => {});
  await migrate(pool, () => {}); // twice: must be a no-op the second time
});
after(() => db.close());

const sourceOf = (products: ReturnType<typeof rawProduct>[]): CatalogSource => ({
  id: 'shopify',
  async *pages(store, at) {
    yield products.map((p) => normalizeShopifyProduct(p, store, at)!);
  },
});

test('saves a refresh and reads it back exactly — prices, sizes, unknown stock', async () => {
  await ingestAll(repo, sourceOf([rawProduct(1), rawProduct(2, { title: 'Black Mini Dress', product_type: 'Dresses', tags: ['womens'] }), rawProduct(3, { variants: [{ price: '12.50', option1: 'S' }] })]), { stores: [STORE], now: () => at1 });
  const one = await repo.get('test.example:1');
  assert.equal(one?.priceMinor, 4000);
  assert.deepEqual(one?.sizesInStock, ['M', 'L']);
  const unknown = await repo.get('test.example:3');
  assert.equal(unknown?.sizesInStock, null);
  assert.equal(unknown?.inStock, null);
  assert.equal((await repo.listAll()).length, 3);
});

test('full-text search, filters and paging', async () => {
  const dress = await repo.search({ query: 'dress', page: 1, limit: 10 });
  assert.equal(dress.total, 1);
  assert.equal(dress.products[0].title, 'Black Mini Dress');
  const women = await repo.search({ gender: 'women', page: 1, limit: 10 });
  assert.equal(women.total, 1);
  const paged = await repo.search({ page: 2, limit: 2 });
  assert.equal(paged.total, 3);
  assert.equal(paged.products.length, 1);
});

test('a complete refresh delists what the shop dropped; a later sighting brings it back', async () => {
  await ingestAll(repo, sourceOf([rawProduct(1), rawProduct(2)]), { stores: [STORE], now: () => at2 });
  assert.equal(await repo.get('test.example:3'), undefined);
  assert.equal((await repo.listAll()).length, 2);
  await ingestAll(repo, sourceOf([rawProduct(1), rawProduct(2), rawProduct(3)]), { stores: [STORE], now: () => new Date('2026-10-03T00:00:00Z') });
  assert.ok(await repo.get('test.example:3'));
});

test('hidden products (occult imagery, homeware) are stored but never served', async () => {
  await repo.upsert([normalizeShopifyProduct(rawProduct(9, { title: 'Baphomet Statue' }), STORE, new Date())!]);
  assert.equal(await repo.get('test.example:9'), undefined);
  assert.equal((await repo.search({ query: 'baphomet', page: 1, limit: 10 })).total, 0);
});

test('the website list can be limited to each shop\'s newest products, always keeping the picks', async () => {
  const newest = await repo.listAll(1);
  assert.equal(newest.length, 1);
  assert.ok((await repo.listAll()).length > 1);
  const pick = (await repo.listAll()).find((p) => p.id !== newest[0].id)!;
  assert.deepEqual((await repo.listAll(1, [pick.id])).map((p) => p.id).sort(), [newest[0].id, pick.id].sort());
});

test('records every run, and the version changes when the catalogue does', async () => {
  const before = await repo.version();
  await repo.upsert([normalizeShopifyProduct(rawProduct(10), STORE, new Date('2026-10-04T00:00:00Z'))!]);
  assert.notEqual(await repo.version(), before);
  const runs = await pool.query('select status, products from ingest_runs order by id');
  assert.ok(runs.rows.length >= 3);
  assert.ok(runs.rows.every((r: { status: string }) => r.status === 'complete'));
});

test('a refresh survives the database dropping its lock connection mid-run', async () => {
  const { EventEmitter } = await import('node:events');
  const client = Object.assign(new EventEmitter(), {
    query: async () => ({ rows: [{ ok: true }] }),
    released: undefined as boolean | undefined,
    release(destroy?: boolean) {
      this.released = destroy;
    },
  });
  const lockOnly = new PgRepository({ connect: async () => client } as unknown as pg.Pool);
  const result = await lockOnly.withIngestLock(async () => {
    client.emit('error', Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }));
    return 'finished';
  });
  assert.equal(result, 'finished');
  assert.equal(client.released, true); // the broken connection is thrown away, not reused
});

