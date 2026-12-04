import type pg from 'pg';

import { ALL_SHOPIFY_STORES, SHOPIFY_STORES } from '../../../constants/catalog/live/stores.ts';
import type { CatalogProduct } from './types.ts';

/**
 * Only shops Shroo currently shows (UK storefronts priced in pounds — see
 * `SHOPIFY_STORES`), and never a shop's own placeholder listing
 * ("SAMPLE-Blanca Dress"). Rows from shops that were dropped stay in the
 * database untouched; they're just never served.
 */
const SHOWN = new Set(SHOPIFY_STORES.map((s) => s.retailerId));
/** Shops that used to be read but are no longer shown (overseas storefronts). */
const HIDDEN_RETAILERS = ALL_SHOPIFY_STORES.map((s) => s.retailerId).filter((id) => !SHOWN.has(id));
for (const id of HIDDEN_RETAILERS) if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`unexpected retailer id ${id}`);
const PLACEHOLDER_TITLE = /^\s*(sample\s*[-–:]|sample\s*$|test\s+product\b|do\s+not\s+(buy|use|purchase)\b)/i;
const SHOWN_SQL = [
  'wearable and delisted_at is null',
  HIDDEN_RETAILERS.length ? `retailer_id not in (${HIDDEN_RETAILERS.map((id) => `'${id}'`).join(', ')})` : '',
  `title !~* '^\\s*(sample\\s*[-–:]|sample\\s*$|test\\s+product\\M|do\\s+not\\s+(buy|use|purchase)\\M)'`,
]
  .filter(Boolean)
  .join(' and ');

export function isShown(p: Pick<CatalogProduct, 'retailerId' | 'title' | 'wearable'>): boolean {
  return p.wearable && !HIDDEN_RETAILERS.includes(p.retailerId) && !PLACEHOLDER_TITLE.test(p.title);
}

export type SearchParams = {
  query?: string;
  category?: string;
  retailer?: string;
  gender?: 'women' | 'men';
  page: number; // 1-based
  limit: number;
};

export type RunRecord = { source: string; retailerId: string; startedAt: Date };
export type RunResult = { status: 'complete' | 'throttled' | 'capped' | 'failed'; pages: number; products: number; delisted: number; error?: string };

/**
 * Everything the ingest job and the API need from storage. `PgRepository`
 * is the real one (Supabase Postgres); `MemoryRepository` backs the tests.
 * Only listed (not delisted), wearable products are ever read back out.
 */
export interface CatalogRepository {
  upsert(products: CatalogProduct[]): Promise<void>;
  /** Marks a shop's products not seen since `seenBefore` as delisted. Returns how many. */
  markDelisted(retailerId: string, seenBefore: Date): Promise<number>;
  startRun(run: RunRecord): Promise<number>;
  /** Marks runs left "running" by a process that died as "interrupted". Only call while holding the ingest lock. */
  closeInterruptedRuns(): Promise<number>;
  finishRun(id: number, result: RunResult): Promise<void>;
  /**
   * Listed, wearable products — the website's start-up product list. With
   * `perShop`, only each shop's newest that many (keeps the download the size
   * the bundled list has always been; the full catalogue stays searchable).
   */
  listAll(perShop?: number, alwaysInclude?: string[]): Promise<CatalogProduct[]>;
  search(params: SearchParams): Promise<{ products: CatalogProduct[]; total: number }>;
  get(id: string): Promise<CatalogProduct | undefined>;
  /** Changes whenever the catalogue does — for caching the big list. */
  version(): Promise<string>;
  /** Runs `fn` only if no other process is refreshing; otherwise returns undefined. */
  withIngestLock<T>(fn: () => Promise<T>): Promise<T | undefined>;
}

// ---------------------------------------------------------------------------
//  Postgres (Supabase)
// ---------------------------------------------------------------------------

const COLUMNS = `id, source, retailer_id, brand, handle, title, url, product_type, category, wearable, gender, image, images,
  currency, price_minor, was_price_minor, color, sizes, sizes_in_stock, in_stock, shop_created_at, last_checked_at`;

type Row = {
  id: string; source: string; retailer_id: string; brand: string; handle: string; title: string; url: string;
  product_type: string | null; category: string; wearable: boolean; gender: 'women' | 'men' | null; image: string;
  images: string[]; currency: string; price_minor: number | null; was_price_minor: number | null; color: string | null;
  sizes: string[]; sizes_in_stock: string[] | null; in_stock: boolean | null; shop_created_at: Date | null; last_checked_at: Date;
};

const fromRow = (r: Row): CatalogProduct => ({
  id: r.id,
  source: r.source,
  retailerId: r.retailer_id,
  brand: r.brand,
  handle: r.handle,
  title: r.title,
  url: r.url,
  productType: r.product_type,
  category: r.category,
  wearable: r.wearable,
  gender: r.gender,
  image: r.image,
  images: r.images,
  currency: r.currency,
  priceMinor: r.price_minor,
  wasPriceMinor: r.was_price_minor,
  color: r.color,
  sizes: r.sizes,
  sizesInStock: r.sizes_in_stock,
  inStock: r.in_stock,
  shopCreatedAt: r.shop_created_at ? r.shop_created_at.toISOString() : null,
  lastCheckedAt: r.last_checked_at.toISOString(),
});

/** Arbitrary constant for pg_try_advisory_lock — "only one refresh at a time" across processes. */
const INGEST_LOCK_KEY = 7_340_211;

export class PgRepository implements CatalogRepository {
  constructor(private readonly pool: pg.Pool) {}

  async upsert(products: CatalogProduct[]): Promise<void> {
    if (!products.length) return;
    // One statement per batch: json_to_recordset turns the page into rows.
    await this.pool.query(
      `insert into catalog_products (${COLUMNS}, delisted_at)
       select id, source, retailer_id, brand, handle, title, url, product_type, category, wearable, gender, image, images,
              currency, price_minor, was_price_minor, color, sizes, sizes_in_stock, in_stock, shop_created_at, last_checked_at, null
       from json_to_recordset($1::json) as x(
         id text, source text, retailer_id text, brand text, handle text, title text, url text, product_type text,
         category text, wearable boolean, gender text, image text, images jsonb, currency text, price_minor integer,
         was_price_minor integer, color text, sizes jsonb, sizes_in_stock jsonb, in_stock boolean,
         shop_created_at timestamptz, last_checked_at timestamptz)
       on conflict (id) do update set
         source = excluded.source, retailer_id = excluded.retailer_id, brand = excluded.brand, handle = excluded.handle,
         title = excluded.title, url = excluded.url, product_type = excluded.product_type, category = excluded.category,
         wearable = excluded.wearable, gender = excluded.gender, image = excluded.image, images = excluded.images,
         currency = excluded.currency, price_minor = excluded.price_minor, was_price_minor = excluded.was_price_minor,
         color = excluded.color, sizes = excluded.sizes, sizes_in_stock = excluded.sizes_in_stock, in_stock = excluded.in_stock,
         shop_created_at = excluded.shop_created_at, last_checked_at = excluded.last_checked_at, delisted_at = null`,
      [
        JSON.stringify(
          products.map((p) => ({
            id: p.id, source: p.source, retailer_id: p.retailerId, brand: p.brand, handle: p.handle, title: p.title, url: p.url,
            product_type: p.productType, category: p.category, wearable: p.wearable, gender: p.gender, image: p.image,
            images: p.images, currency: p.currency, price_minor: p.priceMinor, was_price_minor: p.wasPriceMinor, color: p.color,
            sizes: p.sizes, sizes_in_stock: p.sizesInStock, in_stock: p.inStock, shop_created_at: p.shopCreatedAt,
            last_checked_at: p.lastCheckedAt,
          })),
        ),
      ],
    );
  }

  async markDelisted(retailerId: string, seenBefore: Date): Promise<number> {
    const res = await this.pool.query(
      `update catalog_products set delisted_at = now()
       where retailer_id = $1 and delisted_at is null and last_checked_at < $2`,
      [retailerId, seenBefore],
    );
    return res.rowCount ?? 0;
  }

  async startRun(run: RunRecord): Promise<number> {
    const res = await this.pool.query<{ id: string }>(
      `insert into ingest_runs (source, retailer_id, started_at, status) values ($1, $2, $3, 'running') returning id`,
      [run.source, run.retailerId, run.startedAt],
    );
    return Number(res.rows[0].id);
  }

  async closeInterruptedRuns(): Promise<number> {
    const res = await this.pool.query(
      `update ingest_runs set status = 'interrupted', finished_at = coalesce(finished_at, now()), error = coalesce(error, 'the refresh process stopped before finishing')
       where status = 'running'`,
    );
    return res.rowCount ?? 0;
  }

  async finishRun(id: number, r: RunResult): Promise<void> {
    await this.pool.query(
      `update ingest_runs set finished_at = now(), status = $2, pages = $3, products = $4, delisted = $5, error = $6 where id = $1`,
      [id, r.status, r.pages, r.products, r.delisted, r.error ?? null],
    );
  }

  async listAll(perShop?: number, alwaysInclude: string[] = []): Promise<CatalogProduct[]> {
    const res = perShop
      ? await this.pool.query<Row>(
          `select ${COLUMNS} from (
             select *, row_number() over (partition by retailer_id order by shop_created_at desc nulls last, id) as n
             from catalog_products where ${SHOWN_SQL}
           ) ranked where n <= $1 or id = any($2::text[]) order by retailer_id, id`,
          [perShop, alwaysInclude],
        )
      : await this.pool.query<Row>(`select ${COLUMNS} from catalog_products where ${SHOWN_SQL} order by retailer_id, id`);
    return res.rows.map(fromRow);
  }

  async search(p: SearchParams): Promise<{ products: CatalogProduct[]; total: number }> {
    const where = [SHOWN_SQL];
    const args: unknown[] = [];
    const arg = (v: unknown) => {
      args.push(v);
      return `$${args.length}`;
    };
    if (p.query) where.push(`search @@ websearch_to_tsquery('simple', ${arg(p.query)})`);
    if (p.category) where.push(`category = ${arg(p.category)}`);
    if (p.retailer) where.push(`retailer_id = ${arg(p.retailer)}`);
    if (p.gender) where.push(`gender = ${arg(p.gender)}`);
    const clause = where.join(' and ');
    const total = await this.pool.query<{ n: string }>(`select count(*) as n from catalog_products where ${clause}`, args);
    const order = p.query ? `ts_rank(search, websearch_to_tsquery('simple', $1)) desc, id` : 'shop_created_at desc nulls last, id';
    const rows = await this.pool.query<Row>(
      `select ${COLUMNS} from catalog_products where ${clause} order by ${order} limit ${arg(p.limit)} offset ${arg((p.page - 1) * p.limit)}`,
      args,
    );
    return { products: rows.rows.map(fromRow), total: Number(total.rows[0].n) };
  }

  async get(id: string): Promise<CatalogProduct | undefined> {
    const res = await this.pool.query<Row>(
      `select ${COLUMNS} from catalog_products where id = $1 and ${SHOWN_SQL}`,
      [id],
    );
    return res.rows[0] ? fromRow(res.rows[0]) : undefined;
  }

  async version(): Promise<string> {
    const res = await this.pool.query<{ v: string | null }>(
      `select coalesce(max(last_checked_at)::text, '') || ':' || count(*)::text || ':' ||
              coalesce(max(delisted_at)::text, '') as v from catalog_products`,
    );
    return res.rows[0].v ?? '';
  }

  async withIngestLock<T>(fn: () => Promise<T>): Promise<T | undefined> {
    // Session-level advisory lock: hold one connection for the whole run,
    // nudging it once a minute so it isn't dropped for being idle. If the
    // database drops it anyway, the lock goes with it — the refresh carries
    // on (the lock only stops two refreshes overlapping) rather than crashing.
    const client = await this.pool.connect();
    let lost = false;
    const onError = () => {
      lost = true;
    };
    client.on('error', onError);
    const heartbeat = setInterval(() => {
      if (!lost) client.query('select 1').catch(onError);
    }, 60_000);
    try {
      const got = await client.query<{ ok: boolean }>('select pg_try_advisory_lock($1) as ok', [INGEST_LOCK_KEY]);
      if (!got.rows[0].ok) return undefined;
      try {
        return await fn();
      } finally {
        if (!lost) await client.query('select pg_advisory_unlock($1)', [INGEST_LOCK_KEY]).catch(onError);
      }
    } finally {
      clearInterval(heartbeat);
      client.off('error', onError);
      client.release(lost);
    }
  }
}

// ---------------------------------------------------------------------------
//  In memory (tests)
// ---------------------------------------------------------------------------

export class MemoryRepository implements CatalogRepository {
  readonly rows = new Map<string, CatalogProduct & { delistedAt: string | null }>();
  readonly runs: (RunRecord & Partial<Omit<RunResult, 'status'>> & { id: number; status?: RunResult['status'] | 'interrupted' })[] = [];
  private locked = false;

  async upsert(products: CatalogProduct[]) {
    for (const p of products) this.rows.set(p.id, { ...p, delistedAt: null });
  }
  async markDelisted(retailerId: string, seenBefore: Date) {
    let n = 0;
    for (const r of this.rows.values()) {
      if (r.retailerId === retailerId && !r.delistedAt && Date.parse(r.lastCheckedAt) < seenBefore.getTime()) {
        r.delistedAt = new Date().toISOString();
        n++;
      }
    }
    return n;
  }
  async startRun(run: RunRecord) {
    this.runs.push({ ...run, id: this.runs.length + 1 });
    return this.runs.length;
  }
  async finishRun(id: number, result: RunResult) {
    Object.assign(this.runs[id - 1], result);
  }
  async closeInterruptedRuns() {
    const open = this.runs.filter((r) => !r.status);
    for (const r of open) Object.assign(r, { status: 'interrupted' as const });
    return open.length;
  }
  private live() {
    return [...this.rows.values()].filter((r) => isShown(r) && !r.delistedAt).map(({ delistedAt: _d, ...p }) => p);
  }
  async listAll(perShop?: number, alwaysInclude: string[] = []) {
    const live = this.live();
    if (!perShop) return live;
    const byShop = new Map<string, CatalogProduct[]>();
    for (const p of live) byShop.set(p.retailerId, [...(byShop.get(p.retailerId) ?? []), p]);
    return [...byShop.values()].flatMap((ps) =>
      ps
        .sort((a, b) => (b.shopCreatedAt ?? '').localeCompare(a.shopCreatedAt ?? '') || a.id.localeCompare(b.id))
        .filter((p, i) => i < perShop || alwaysInclude.includes(p.id)),
    );
  }
  async search(p: SearchParams) {
    const words = (p.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const hits = this.live().filter(
      (r) =>
        words.every((w) => `${r.title} ${r.brand} ${r.productType ?? ''}`.toLowerCase().includes(w)) &&
        (!p.category || r.category === p.category) &&
        (!p.retailer || r.retailerId === p.retailer) &&
        (!p.gender || r.gender === p.gender),
    );
    return { products: hits.slice((p.page - 1) * p.limit, p.page * p.limit), total: hits.length };
  }
  async get(id: string) {
    return this.live().find((r) => r.id === id);
  }
  async version() {
    return `${this.rows.size}:${[...this.rows.values()].map((r) => r.lastCheckedAt + (r.delistedAt ?? '')).join('|').length}`;
  }
  async withIngestLock<T>(fn: () => Promise<T>) {
    if (this.locked) return undefined;
    this.locked = true;
    try {
      return await fn();
    } finally {
      this.locked = false;
    }
  }
}
