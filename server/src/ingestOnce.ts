/**
 * One full catalogue refresh, then exit.
 *
 *   npm run ingest
 *
 * Takes a while on purpose — it reads each shop slowly (see INGEST_PAGE_DELAY_MS).
 *
 *   npm run ingest -- --pinned-only    just the home page's hand-picked pieces (seconds)
 */
import { ingestAll, refreshPinned } from './catalog/ingest.ts';
import { loadPinned } from './catalog/pinned.ts';
import { PgRepository } from './catalog/repository.ts';
import { shopifySource } from './catalog/sources/shopify.ts';
import { loadConfig, requireDatabaseUrl } from './config.ts';
import { migrate } from './db/migrate.ts';
import { createPool } from './db/pool.ts';

function report(summary: Awaited<ReturnType<typeof ingestAll>>) {
  if (!summary) return console.log('another refresh is already running — nothing to do');
  const total = summary.reduce((n, x) => n + x.products, 0);
  const notComplete = summary.filter((x) => x.status !== 'complete').map((x) => `${x.retailerId} (${x.status})`);
  console.log(`\n${total} products refreshed across ${summary.length} shops.`);
  if (notComplete.length) console.log(`Not complete this time: ${notComplete.join(', ')} — they keep their previous data.`);
}

const config = loadConfig();
const pool = createPool(requireDatabaseUrl(config));
try {
  await migrate(pool);
  const source = shopifySource({ pageDelayMs: config.ingestPageDelayMs, maxPages: config.ingestMaxPages, log: console.log });
  const repo = new PgRepository(pool);
  const pinned = loadPinned();
  if (process.argv.includes('--pinned-only')) {
    await refreshPinned(repo, source, pinned, new Date(), console.log);
    console.log(`checked ${pinned.length} hand-picked pieces`);
  } else {
    const summary = await ingestAll(repo, source, { pinned, log: console.log });
    report(summary);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
