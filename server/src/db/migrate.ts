/**
 * Applies `migrations/*.sql` in name order, once each, recording what ran in
 * `schema_migrations`. Safe to run any number of times.
 *
 *   npm run migrate
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

import { loadConfig, requireDatabaseUrl } from '../config.ts';
import { createPool } from './pool.ts';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

export async function migrate(pool: pg.Pool, log: (line: string) => void = console.log): Promise<void> {
  await pool.query(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await pool.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name));
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(readFileSync(join(DIR, file), 'utf8'));
      await client.query('insert into schema_migrations (name) values ($1)', [file]);
      await client.query('commit');
      log(`applied ${file}`);
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pool = createPool(requireDatabaseUrl(loadConfig()));
  migrate(pool)
    .then(() => console.log('database is up to date'))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
