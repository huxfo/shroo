/**
 * What the catalogue refreshes have done: the latest run per shop, and how
 * many products are stored and served.
 *
 *   npm run status
 */
import { loadConfig, requireDatabaseUrl } from './config.ts';
import { createPool } from './db/pool.ts';

const pool = createPool(requireDatabaseUrl(loadConfig()));
try {
  const runs = await pool.query(
    `select distinct on (retailer_id) retailer_id, status, pages, products, delisted, coalesce(error, '') as error, started_at, finished_at
     from ingest_runs order by retailer_id, id desc`,
  );
  for (const r of runs.rows.sort((a, b) => a.started_at - b.started_at)) {
    const took = r.finished_at ? `${Math.round((r.finished_at - r.started_at) / 1000)}s` : 'running…';
    console.log(
      `${r.retailer_id.padEnd(20)} ${r.status.padEnd(9)} ${String(r.products).padStart(6)} products  ${String(r.pages).padStart(3)} pages  ${took.padStart(8)}` +
        (r.delisted ? `  ${r.delisted} delisted` : '') +
        (r.error ? `  ${r.error.slice(0, 70)}` : ''),
    );
  }
  const t = await pool.query(
    `select count(*)::int as stored, count(*) filter (where wearable and delisted_at is null)::int as served, max(last_checked_at) as latest from catalog_products`,
  );
  const { stored, served, latest } = t.rows[0];
  console.log(`\n${stored} products stored, ${served} served (clothing, shoes and hats; nothing delisted or hidden)${latest ? `, last checked ${latest.toISOString()}` : ''}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
