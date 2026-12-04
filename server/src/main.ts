/**
 * The Shroo server: the catalogue API, plus a catalogue refresh every
 * INGEST_INTERVAL_HOURS while it runs (the first one shortly after start).
 *
 *   npm run dev     (restarts on code changes)
 *   npm start
 */
import { ingestAll } from './catalog/ingest.ts';
import { loadPinned } from './catalog/pinned.ts';
import { PgRepository } from './catalog/repository.ts';
import { shopifySource } from './catalog/sources/shopify.ts';
import { loadConfig, requireDatabaseUrl } from './config.ts';
import { migrate } from './db/migrate.ts';
import { createPool } from './db/pool.ts';
import { createApi } from './http/server.ts';

const config = loadConfig();
const pool = createPool(requireDatabaseUrl(config));
await migrate(pool);
const repo = new PgRepository(pool);
const pinned = loadPinned();

const api = createApi({ repo, corsOrigins: config.corsOrigins, trustProxy: config.trustProxy, capturePerShop: config.capturePerShop, alwaysInclude: pinned.map((p) => p.id), log: console.error });
api.listen(config.port, () => {
  console.log(`Shroo API on http://localhost:${config.port}  (try /health, /catalog/products?query=dress)`);
});

const source = shopifySource({ pageDelayMs: config.ingestPageDelayMs, maxPages: config.ingestMaxPages, log: console.log });
async function refresh() {
  console.log(`[${new Date().toISOString()}] catalogue refresh starting`);
  try {
    const summary = await ingestAll(repo, source, { pinned, log: console.log });
    console.log(summary ? `catalogue refresh done (${summary.reduce((n, s) => n + s.products, 0)} products)` : 'refresh skipped — another one is running');
  } catch (e) {
    console.error('catalogue refresh failed:', e instanceof Error ? e.message : e);
  }
}
if (config.ingestIntervalHours > 0) {
  setTimeout(refresh, 10_000);
  setInterval(refresh, config.ingestIntervalHours * 3_600_000);
}

const stop = () => {
  api.close();
  void pool.end().finally(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
