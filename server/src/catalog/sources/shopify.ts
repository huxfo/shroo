import { categoryFor, isClothingOrShoes } from '../../../../constants/catalog/categories.ts';
import { storeBase, type ShopifyStore } from '../../../../constants/catalog/live/stores.ts';
import { SourceCapped, SourceThrottled, type CatalogProduct, type CatalogSource } from '../types.ts';

/**
 * Products straight from each shop's public `products.json` — the same data
 * the shop's own theme reads. That endpoint rate-limits hard (a few quick
 * pages earn a 429 with `retry-after: 60`), so this reads slowly: one page at
 * a time, a pause between pages, and on a 429 it waits as long as the shop
 * asks (up to a cap) before trying the same page again.
 */

const PAGE_SIZE = 250;
const MAX_ATTEMPTS = 4;
/** Waits before retrying a page after a timeout or network error. */
const NETWORK_RETRY_MS = [10_000, 30_000];
const MAX_WAIT_MS = 5 * 60_000;
const USER_AGENT = 'ShrooCatalogue/1.0 (+https://shroo.uk)';

export type ShopifySourceOptions = {
  pageDelayMs: number;
  maxPages: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
};

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function shopifySource(options: ShopifySourceOptions): CatalogSource {
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? realSleep;
  const log = options.log ?? (() => {});

  async function getPage(store: ShopifyStore, page: number): Promise<unknown[]> {
    const url = `${storeBase(store)}/products.json?limit=${PAGE_SIZE}&page=${page}`;
    let networkFailures = 0;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let res: Response;
      try {
        res = await doFetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
      } catch (e) {
        // A timeout or dropped connection: try the same page again a couple
        // of times before giving up on the shop for this run.
        const wait = NETWORK_RETRY_MS[networkFailures++];
        if (wait === undefined) throw e;
        log(`${store.brand}: ${e instanceof Error ? e.message : e} on page ${page}, retrying in ${wait / 1000}s`);
        await sleep(wait);
        attempt--; // network retries don't use up the rate-limit attempts
        continue;
      }
      if (res.status === 429 || res.status === 503) {
        const asked = Number(res.headers.get('retry-after'));
        const wait = Math.min(MAX_WAIT_MS, (Number.isFinite(asked) && asked > 0 ? asked : 60) * 1000);
        log(`${store.brand}: ${res.status} on page ${page}, waiting ${Math.round(wait / 1000)}s (attempt ${attempt}/${MAX_ATTEMPTS})`);
        if (attempt === MAX_ATTEMPTS) break;
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`${store.brand}: HTTP ${res.status} on page ${page}`);
      const body = (await res.json()) as { products?: unknown };
      return Array.isArray(body.products) ? body.products : [];
    }
    throw new SourceThrottled(store.retailerId);
  }

  return {
    id: 'shopify',
    async one(store, handle, checkedAt) {
      const url = `${storeBase(store)}/products/${encodeURIComponent(handle)}.js`;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const res = await doFetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
        if (res.status === 404) return null;
        if (res.status === 429 || res.status === 503) {
          const asked = Number(res.headers.get('retry-after'));
          if (attempt === MAX_ATTEMPTS) break;
          await sleep(Math.min(MAX_WAIT_MS, (Number.isFinite(asked) && asked > 0 ? asked : 60) * 1000));
          continue;
        }
        if (!res.ok) throw new Error(`${store.brand}: HTTP ${res.status} for ${handle}`);
        return normalizeShopifyProduct(fromProductJs(await res.json()), store, checkedAt);
      }
      throw new SourceThrottled(store.retailerId);
    },
    async *pages(store, checkedAt) {
      for (let page = 1; page <= options.maxPages; page++) {
        const raw = await getPage(store, page);
        const products = raw.map((p) => normalizeShopifyProduct(p, store, checkedAt)).filter((p): p is CatalogProduct => !!p);
        if (products.length) yield products;
        // Only an empty page means the end — some shops return a few short of
        // a full page mid-list (Oh Polly sends 248), which isn't the last page.
        if (raw.length === 0) return;
        await sleep(options.pageDelayMs);
      }
      throw new SourceCapped(store.retailerId, options.maxPages);
    },
  };
}

// ---------------------------------------------------------------------------
//  Normalising one products.json entry
// ---------------------------------------------------------------------------

type RawVariant = { price?: unknown; compare_at_price?: unknown; available?: unknown; option1?: unknown; option2?: unknown; option3?: unknown };
export type RawShopifyProduct = {
  id?: unknown;
  title?: unknown;
  handle?: unknown;
  product_type?: unknown;
  tags?: unknown;
  created_at?: unknown;
  options?: { name?: unknown; values?: unknown }[];
  variants?: RawVariant[];
  images?: { src?: unknown }[];
};

/** Which option is the garment size — the same rule the app uses (`sizeOptionIndex` in constants/catalog/live/shopify.ts). */
export function sizeOptionIndex(names: string[]): number {
  const exact = ['size', 'sizes', 'uk size', 'us size', 'eu size', 'au size', 'shoe size', 'item size', 'dress size'];
  const lower = names.map((n) => n.trim().toLowerCase());
  const hit = lower.findIndex((n) => exact.includes(n));
  if (hit >= 0) return hit;
  return lower.findIndex((n) => n.includes('size') && !n.includes('cup'));
}

/** "29.99" → 2999. Exact for the two-decimal prices shops publish; undefined for anything else. */
export function decimalToMinor(raw: unknown): number | undefined {
  const s = typeof raw === 'number' ? raw.toFixed(2) : typeof raw === 'string' ? raw.trim() : '';
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return undefined;
  return Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/**
 * A `products/<handle>.js` response (prices in cents, images as bare URLs,
 * `type` not `product_type`) reshaped into a products.json entry, so one
 * normaliser handles both.
 */
export function fromProductJs(input: unknown): RawShopifyProduct {
  const j = input as {
    id?: unknown; title?: unknown; handle?: unknown; type?: unknown; tags?: unknown; created_at?: unknown;
    options?: { name?: unknown; values?: unknown }[]; images?: unknown[];
    variants?: { price?: unknown; compare_at_price?: unknown; available?: unknown; option1?: unknown; option2?: unknown; option3?: unknown }[];
  };
  const cents = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? (v / 100).toFixed(2) : null);
  return {
    id: j.id,
    title: j.title,
    handle: j.handle,
    product_type: j.type,
    tags: j.tags,
    created_at: j.created_at,
    options: j.options,
    variants: (j.variants ?? []).map((v) => ({ ...v, price: cents(v.price), compare_at_price: cents(v.compare_at_price) })),
    images: (j.images ?? []).map((src) => ({ src: typeof src === 'string' && src.startsWith('//') ? `https:${src}` : src })),
  };
}

export function normalizeShopifyProduct(input: unknown, store: ShopifyStore, checkedAt: Date): CatalogProduct | null {
  const p = input as RawShopifyProduct;
  const shopifyId = typeof p.id === 'number' || typeof p.id === 'string' ? String(p.id) : undefined;
  const title = str(p.title);
  const handle = str(p.handle);
  const images = (p.images ?? []).map((i) => str(i?.src)).filter((u): u is string => !!u && u.startsWith('http')).slice(0, 6);
  if (!shopifyId || !title || !handle || !images.length) return null;

  const variants = Array.isArray(p.variants) ? p.variants : [];
  const options = (p.options ?? []).map((o) => ({ name: str(o?.name) ?? '', values: Array.isArray(o?.values) ? o.values.map(String) : [] }));
  const si = sizeOptionIndex(options.map((o) => o.name));
  const ci = options.findIndex((o) => /^colou?r$/i.test(o.name));
  const optionOf = (v: RawVariant, i: number) => str(i === 0 ? v.option1 : i === 1 ? v.option2 : i === 2 ? v.option3 : undefined);

  // Stock: only when every variant says. One variant without a flag → unknown.
  const flagsKnown = variants.length > 0 && variants.every((v) => typeof v.available === 'boolean');
  const sizes = si >= 0 ? [...new Set(options[si].values.map((s) => s.trim()).filter(Boolean))] : [];
  const sizesInStock = !flagsKnown
    ? null
    : si >= 0
      ? sizes.filter((size) => variants.some((v) => v.available === true && optionOf(v, si)?.toLowerCase() === size.toLowerCase()))
      : [];
  const inStock = !flagsKnown ? null : si >= 0 ? (sizesInStock ?? []).length > 0 : variants.some((v) => v.available === true);

  // Price: the cheapest buyable variant (or cheapest listed if none are buyable).
  const buyable = flagsKnown ? variants.filter((v) => v.available === true) : [];
  const pool = buyable.length ? buyable : variants;
  const prices = pool.map((v) => decimalToMinor(v.price)).filter((n): n is number => n !== undefined && n > 0);
  const priceMinor = prices.length ? Math.min(...prices) : null;
  const compares = pool.map((v) => decimalToMinor(v.compare_at_price)).filter((n): n is number => n !== undefined && n > 0);
  const wasMax = compares.length ? Math.max(...compares) : null;
  const wasPriceMinor = priceMinor !== null && wasMax !== null && wasMax > priceMinor ? wasMax : null;

  const productType = str(p.product_type) ?? null;
  const tags = (Array.isArray(p.tags) ? p.tags.join(' ') : typeof p.tags === 'string' ? p.tags : '').toLowerCase();
  const meta = `${productType ?? ''} ${tags}`.toLowerCase();
  const tagged = /\bwom[ae]n'?s?\b|\bladies\b/.test(meta) ? 'women' : /\bm[ae]n'?s?\b/.test(meta) ? 'men' : null;
  const createdMs = typeof p.created_at === 'string' ? Date.parse(p.created_at) : NaN;

  return {
    id: `${store.domain}:${shopifyId}`,
    source: 'shopify',
    retailerId: store.retailerId,
    brand: store.brand,
    handle,
    title,
    url: `${storeBase(store)}/products/${handle}`,
    productType,
    category: categoryFor(productType ?? undefined, title),
    wearable: isClothingOrShoes(productType ?? undefined, title),
    gender: tagged ?? store.department ?? null,
    image: images[0],
    images,
    currency: store.currency,
    priceMinor,
    wasPriceMinor,
    color: ci >= 0 ? (optionOf(variants[0] ?? {}, ci) ?? null) : null,
    sizes,
    sizesInStock,
    inStock,
    shopCreatedAt: Number.isFinite(createdMs) ? new Date(createdMs).toISOString() : null,
    lastCheckedAt: checkedAt.toISOString(),
  };
}
