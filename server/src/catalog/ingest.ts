import { SHOPIFY_STORES, type ShopifyStore } from '../../../constants/catalog/live/stores.ts';
import type { PinnedProduct } from './pinned.ts';
import type { CatalogRepository, RunResult } from './repository.ts';
import { SourceIncomplete, type CatalogSource } from './types.ts';

export type IngestSummary = { retailerId: string } & RunResult;

/**
 * Refreshes the catalogue from a source, one shop at a time (never in
 * parallel — slow and steady is what keeps the shops from blocking us).
 *
 * Products are saved page by page as they arrive, so a run that's cut short
 * still keeps what it read. Only a shop whose run *completed* has its unseen
 * products marked delisted — a throttled, capped or failed run never removes
 * anything, because "we couldn't finish reading" isn't "it's gone".
 *
 * Holds a database lock for the whole run, so two processes (say, the server's
 * schedule and a manual `npm run ingest`) can't refresh at once.
 */
export async function ingestAll(
  repo: CatalogRepository,
  source: CatalogSource,
  options: { stores?: ShopifyStore[]; pinned?: PinnedProduct[]; log?: (line: string) => void; now?: () => Date } = {},
): Promise<IngestSummary[] | undefined> {
  const stores = options.stores ?? SHOPIFY_STORES;
  const log = options.log ?? (() => {});
  const now = options.now ?? (() => new Date());

  return repo.withIngestLock(async () => {
    const summaries: IngestSummary[] = [];
    const startedAll = now();
    // We hold the lock, so anything still "running" belongs to a process that died.
    const interrupted = await repo.closeInterruptedRuns();
    if (interrupted) log(`marked ${interrupted} unfinished run(s) from an earlier refresh as interrupted`);
    for (const store of stores) {
      const startedAt = now();
      const runId = await repo.startRun({ source: source.id, retailerId: store.retailerId, startedAt });
      const result: RunResult = { status: 'complete', pages: 0, products: 0, delisted: 0 };
      try {
        for await (const page of source.pages(store, startedAt)) {
          await repo.upsert(page);
          result.pages++;
          result.products += page.length;
        }
        result.delisted = await repo.markDelisted(store.retailerId, startedAt);
      } catch (e) {
        result.status = e instanceof SourceIncomplete ? e.status : 'failed';
        result.error = e instanceof Error ? e.message : String(e);
      }
      await repo.finishRun(runId, result);
      summaries.push({ retailerId: store.retailerId, ...result });
      log(
        `${store.brand.padEnd(20)} ${result.status.padEnd(9)} ${String(result.products).padStart(5)} products` +
          (result.delisted ? `, ${result.delisted} delisted` : '') +
          (result.error ? `  (${result.error})` : ''),
      );
    }
    await refreshPinned(repo, source, options.pinned ?? [], startedAll, log);
    return summaries;
  });
}

/**
 * Re-reads, one by one, any hand-picked piece this refresh didn't reach — a
 * shop capped at the page limit, or a run cut short. Skips the rest.
 */
export async function refreshPinned(
  repo: CatalogRepository,
  source: CatalogSource,
  pinned: PinnedProduct[],
  since: Date,
  log: (line: string) => void = () => {},
): Promise<void> {
  if (!source.one) return;
  for (const pin of pinned) {
    const current = await repo.get(pin.id);
    if (current && Date.parse(current.lastCheckedAt) >= since.getTime()) continue;
    try {
      const product = await source.one(pin.store, pin.handle, new Date());
      if (product) {
        await repo.upsert([product]);
        log(`picked piece ${pin.store.brand} / ${pin.handle}: refreshed on its own`);
      } else {
        log(`picked piece ${pin.store.brand} / ${pin.handle}: the shop no longer has it — swap it in constants/editorial/showcase.json`);
      }
    } catch (e) {
      log(`picked piece ${pin.store.brand} / ${pin.handle}: couldn't check (${e instanceof Error ? e.message : e})`);
    }
  }
}
