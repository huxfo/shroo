/**
 * The live retailer source.
 *
 * Twenty-seven of the twenty-eight shops in Shroo's catalogue run on Shopify, which means each one
 * publishes its own storefront data as JSON — the same data the shop's own theme
 * reads to decide what to show as buyable:
 *
 *   GET https://<domain>/products.json?limit=250&page=N   → a page of the catalogue
 *   GET https://<domain>/products/<handle>.js             → one product, right now
 *   GET https://<domain>/meta.json                        → the shop's currency
 *
 * These are the retailer's public endpoints, not scraped HTML, so the fields we
 * care about are exact: `variants[].available` is the shop's own stock flag and
 * `variants[].price` its current price. Both endpoints send
 * `access-control-allow-origin: *`, so this works on web as well as native.
 *
 * The two endpoints disagree about shape, which is why `toRaw*` exists:
 *
 * |              | products.json          | products/<handle>.js      |
 * |--------------|------------------------|---------------------------|
 * | price        | decimal string "55.00" | integer cents 5500        |
 * | description  | `body_html`            | `description`             |
 * | category     | `product_type`         | `type`                    |
 * | images       | `[{ src }]`            | `["//cdn…"]` (no scheme)  |
 * | missing      | absent from list       | HTTP 404                  |
 *
 * `toRaw*` normalises price to the same representation either way: integer
 * minor units (cents/pence), never a float. The `.json` endpoint's decimal
 * string is the one point that conversion passes through a float at all
 * (`decimalToMinor` in `constants/money.ts`); the `.js` endpoint is already
 * integer cents on the wire and needs no conversion. Everything downstream —
 * `priceOf`, totals, saved-item comparisons — is exact integer arithmetic.
 *
 * Nothing here invents a value. A field the retailer doesn't publish comes back
 * `undefined`, and stock we couldn't read becomes `unknownAvailability(...)` —
 * never a full size run marked available.
 */

import { decimalToMinor } from '@/constants/money';

import { knownAvailability, unknownAvailability, type Availability } from '../availability';
import { catalogApiUrl, liveCheckBase } from './catalogApi';
import { SHOPIFY_STORES, storeBase, type ShopifyStore } from './stores';

// ---------------------------------------------------------------------------
//  The shops with a live source
// ---------------------------------------------------------------------------

// The list itself lives in `./stores.ts` — plain data with no app imports,
// so the catalogue server (`server/`) reads exactly the same shops.
export { SHOPIFY_STORES, storeBase, type ShopifyStore } from './stores';
export function storeFor(key: string): ShopifyStore | undefined {
  return SHOPIFY_STORES.find((s) => s.retailerId === key || s.brand === key || s.domain === key);
}

/** Whether a retailer (by id, brand name or domain) has a source we can actually read. */
export function hasLiveSource(key: string): boolean {
  return !!storeFor(key);
}

// ---------------------------------------------------------------------------
//  Wire shapes
// ---------------------------------------------------------------------------

type RawVariant = {
  /** The shop's own numeric variant id — what a cart permalink (`/cart/{id}:{qty}`) addresses. */
  id: number;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
  /** Integer minor units (cents/pence) — normalised whichever endpoint this came from. */
  price: number;
  compareAtPrice?: number;
  available: boolean;
};

type RawOption = { name: string; values: string[] };

/** One product, normalised across the two endpoint shapes. */
export type RawProduct = {
  shopifyId: number;
  handle: string;
  title: string;
  productType?: string;
  descriptionHtml?: string;
  options: RawOption[];
  variants: RawVariant[];
  images: string[];
  /** Product-level buyable flag. Only `.js` supplies it; derived otherwise. */
  available?: boolean;
};

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** `//cdn.shopify.com/…` → `https://cdn.shopify.com/…`; leaves absolute URLs alone. */
function absoluteUrl(u: unknown): string | undefined {
  if (typeof u !== 'string' || !u) return undefined;
  if (u.startsWith('//')) return `https:${u}`;
  return u.startsWith('http') ? u : undefined;
}

function toOptions(raw: unknown): RawOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((o) => ({
      name: typeof o?.name === 'string' ? o.name : '',
      values: Array.isArray(o?.values) ? o.values.filter((v: unknown) => typeof v === 'string') : [],
    }))
    .filter((o) => o.name);
}

/**
 * A shop's product name as words only: some shops put markup in their titles
 * ("<b>DREAM</b> Amelie Open Back Midi Dress"), which would otherwise show
 * on screen as code.
 */
export function cleanTitle(raw: unknown): string {
  return String(raw ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** A `products.json` entry — prices are decimal strings, images are objects. */
export function toRawFromList(p: any): RawProduct | undefined {
  if (!p || typeof p.handle !== 'string' || typeof p.title !== 'string') return undefined;
  const variants: RawVariant[] = (Array.isArray(p.variants) ? p.variants : [])
    .map((v: any) => {
      // "55.00" → 5500 minor units. See `constants/money.ts` — this is the one
      // point a price is allowed to pass through a float, converting it exactly.
      const price = decimalToMinor(v?.price);
      const id = num(v?.id);
      // No id, no sale: a variant we can't address in a cart permalink isn't
      // one this app can offer to buy, so it's dropped rather than kept with
      // a placeholder id that would silently add the wrong thing to a cart.
      if (price === undefined || id === undefined) return undefined;
      return {
        id,
        option1: v.option1, option2: v.option2, option3: v.option3,
        price,
        compareAtPrice: decimalToMinor(v?.compare_at_price),
        available: v?.available === true,
      };
    })
    .filter(Boolean) as RawVariant[];

  return {
    shopifyId: Number(p.id),
    handle: p.handle,
    title: cleanTitle(p.title),
    productType: typeof p.product_type === 'string' && p.product_type.trim() ? p.product_type.trim() : undefined,
    descriptionHtml: typeof p.body_html === 'string' ? p.body_html : undefined,
    options: toOptions(p.options),
    variants,
    images: (Array.isArray(p.images) ? p.images : [])
      .map((i: any) => absoluteUrl(typeof i === 'string' ? i : i?.src))
      .filter(Boolean) as string[],
  };
}

/** A `products/<handle>.js` response — prices are integer cents, images are bare strings. */
export function toRawFromDetail(p: any): RawProduct | undefined {
  if (!p || typeof p.handle !== 'string' || typeof p.title !== 'string') return undefined;
  // Already integer minor units on the wire — no conversion needed, which is
  // exactly why this endpoint is the more trustworthy of the two for money:
  // nothing here ever passes through a float.
  const variants: RawVariant[] = (Array.isArray(p.variants) ? p.variants : [])
    .map((v: any) => {
      const price = num(v?.price);
      const id = num(v?.id);
      if (price === undefined || id === undefined) return undefined;
      return {
        id,
        option1: v.option1, option2: v.option2, option3: v.option3,
        price,
        compareAtPrice: num(v?.compare_at_price),
        available: v?.available === true,
      };
    })
    .filter(Boolean) as RawVariant[];

  return {
    shopifyId: Number(p.id),
    handle: p.handle,
    title: cleanTitle(p.title),
    productType: typeof p.type === 'string' && p.type.trim() ? p.type.trim() : undefined,
    descriptionHtml: typeof p.description === 'string' ? p.description : undefined,
    options: toOptions(p.options),
    variants,
    images: (Array.isArray(p.images) ? p.images : []).map(absoluteUrl).filter(Boolean) as string[],
    available: p.available === true,
  };
}

// ---------------------------------------------------------------------------
//  Field extraction — retailer-stated values only
// ---------------------------------------------------------------------------

/**
 * Which option carries the garment size. Shopify names it freely, so we match on
 * the real names seen across these five shops ("Size", "UK Size", "Shoe Size",
 * "item size") and fall back to any option mentioning size. "Cup Size" is
 * excluded: it's a second dimension, not the size run a shopper picks from.
 */
export function sizeOptionIndex(options: RawOption[]): number {
  const name = (i: number) => options[i].name.trim().toLowerCase();
  const exact = ['size', 'sizes', 'uk size', 'us size', 'eu size', 'au size', 'shoe size', 'item size', 'dress size'];
  for (let i = 0; i < options.length; i++) if (exact.includes(name(i))) return i;
  for (let i = 0; i < options.length; i++) {
    const n = name(i);
    if (n.includes('size') && !n.includes('cup')) return i;
  }
  return -1;
}

function optionValue(v: RawVariant, index: number): string | undefined {
  const raw = index === 0 ? v.option1 : index === 1 ? v.option2 : index === 2 ? v.option3 : undefined;
  const s = typeof raw === 'string' ? raw.trim() : '';
  return s || undefined;
}

/**
 * Real availability, straight off the retailer's own `available` flags.
 *
 * `sizesAll` is the shop's published size run in the shop's order; `sizesInStock`
 * is the subset with at least one buyable variant. A product with no size
 * dimension (a bag, a single-variant piece) gets an empty run and the
 * product-level flag — not an invented size list.
 */
export function availabilityOf(raw: RawProduct, checkedAt: number): Availability {
  const si = sizeOptionIndex(raw.options);
  if (si < 0) {
    const anyBuyable = raw.available ?? raw.variants.some((v) => v.available);
    return knownAvailability([], [], checkedAt, anyBuyable);
  }
  const run = raw.options[si].values.map((s) => s.trim()).filter(Boolean);
  const inStock = run.filter((size) =>
    raw.variants.some((v) => v.available && optionValue(v, si)?.toLowerCase() === size.toLowerCase()),
  );
  return knownAvailability(run, inStock, checkedAt);
}

/**
 * Which hosts have proven they report stock honestly.
 *
 * Measured against the real shops: four of the five return exactly what a
 * browser sees, including genuine per-size sold-out flags. Princess Polly's edge
 * does something more dangerous — it answers an unrecognised client with a
 * *valid-looking* payload in which every variant is `available: false`, while a
 * browser sees the same product fully in stock. A suppressed response is
 * therefore indistinguishable from a real sell-out if you just read the flags.
 *
 * So we don't just read the flags. A host earns trust the moment it returns any
 * product with something in stock — suppression can't produce that. Until then,
 * a "nothing is buyable" reading is reported as *unknown*, not as sold out,
 * because we genuinely cannot tell the two apart. Partial availability (some
 * sizes in stock, some not) proves honesty by itself.
 *
 * The cost is a conservative "couldn't confirm" on the rare genuinely
 * sold-out product opened before any in-stock one. That is the right way to be
 * wrong here, and it self-corrects as soon as anything else loads.
 */
const provenHosts = new Set<string>();

export function hostHasProvenStock(domain: string): boolean {
  return provenHosts.has(domain.toLowerCase());
}

/** Test seam. */
export function resetHostTrust(): void {
  provenHosts.clear();
}

/**
 * Availability we're willing to stand behind. Reads the retailer's flags via
 * {@link availabilityOf}, then refuses to report a total sell-out from a host
 * that has never shown us stock — see {@link provenHosts}.
 */
export function trustedAvailabilityOf(
  store: ShopifyStore,
  raw: RawProduct,
  checkedAt: number,
): Availability {
  const host = store.domain.toLowerCase();
  const read = availabilityOf(raw, checkedAt);

  if (read.known && read.inStock) {
    provenHosts.add(host);
    return read;
  }
  if (read.known && !read.inStock && !provenHosts.has(host)) {
    return unknownAvailability('check-failed', read.sizesAll, undefined);
  }
  return read;
}

/** The colour the retailer states, or undefined. Never a made-up colour name. */
export function colorOf(raw: RawProduct): string | undefined {
  const i = raw.options.findIndex((o) => /colou?r/i.test(o.name));
  if (i < 0) return undefined;
  const values = raw.options[i].values.map((s) => s.trim()).filter(Boolean);
  if (values.length === 0) return undefined;
  return values.length === 1 ? values[0].toLowerCase() : `${values.length} colours`;
}

/** HTML → readable plain text, preserving the retailer's line breaks. */
export function htmlToText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<\s*(br|\/p|\/li|\/div|\/h[1-6]|\/tr)\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, '’')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

/** The retailer's own product copy, trimmed to a sane length (long enough for the product page's "more details"). Undefined if they publish none. */
export function descriptionOf(raw: RawProduct): string | undefined {
  const text = htmlToText(raw.descriptionHtml);
  if (!text) return undefined;
  const flat = text.split('\n').join(' · ');
  return flat.length > 2000 ? `${flat.slice(0, 1997)}…` : flat;
}

const FIBRES =
  'cotton|polyester|rayon|viscose|elastane|spandex|nylon|polyamide|wool|linen|silk|acrylic|modal|cupro|lyocell|tencel|cashmere|leather|suede|denim|mesh|satin|velvet|lace|bamboo|hemp|mohair|alpaca';

/**
 * Fibre content, but only when the retailer actually states it — a line with
 * percentages ("57% Nylon 38% Metallic 5% Spandex"), a bare fibre list
 * ("Rayon, Spandex"), or a short fabric phrase ("Dark grey wool fabric").
 *
 * About a third of live products yield one. The rest return `undefined` and the
 * UI omits the row. This replaced a seeded pick from a hard-coded list, which
 * meant every product claimed a material it had never been checked for.
 */
export function materialOf(raw: RawProduct): string | undefined {
  const lines = htmlToText(raw.descriptionHtml)
    .split('\n')
    .map((l) => l.replace(/^[•\-–*\s]+|[\s.]+$/g, '').trim())
    .filter((l) => l.length > 2 && l.length <= 70);

  const fibre = new RegExp(FIBRES, 'i');
  const withPct = lines.find((l) => /\d{1,3}\s*%\s*\w/.test(l) && fibre.test(l));
  if (withPct) return withPct;

  const bareList = lines.find((l) => new RegExp(`^(?:(?:${FIBRES})(?:\\s*(?:,|/|and|&)\\s*)?)+$`, 'i').test(l));
  if (bareList) return bareList;

  return lines.find((l) => fibre.test(l) && /\bfabric\b/i.test(l));
}

/**
 * Current price: the cheapest buyable variant, or the cheapest listed if none
 * are. Integer minor units throughout — `Math.min`/`Math.max` of integers is
 * exact, so this is the one money calculation in the app with no rounding
 * question to even ask.
 */
export function priceOf(raw: RawProduct): { priceMinor: number; wasPriceMinor?: number } | undefined {
  // A £0 variant is a free gift or a placeholder, never something to sell.
  const paid = raw.variants.filter((v) => v.price > 0);
  const pool = paid.filter((v) => v.available);
  const from = (pool.length ? pool : paid).map((v) => v.price);
  if (from.length === 0) return undefined;
  const priceMinor = Math.min(...from);
  const compares = (pool.length ? pool : paid)
    .map((v) => v.compareAtPrice)
    .filter((n): n is number => n !== undefined && n > priceMinor);
  return { priceMinor, wasPriceMinor: compares.length ? Math.max(...compares) : undefined };
}

export function productUrlFor(store: ShopifyStore, handle: string): string {
  return `${storeBase(store)}/products/${handle}`;
}

/**
 * Every size this product comes in, mapped to the shop's own numeric variant
 * id — what a cart permalink addresses to add *that exact* line to the real
 * cart. Empty for a product with no size dimension; see {@link singleVariantId}
 * for that case.
 */
export function variantIdsBySize(raw: RawProduct): Record<string, number> {
  const si = sizeOptionIndex(raw.options);
  if (si < 0) return {};
  const out: Record<string, number> = {};
  for (const v of raw.variants) {
    const size = optionValue(v, si);
    if (size) out[size] = v.id;
  }
  return out;
}

/** The one variant id of a product with no size dimension (a bag, say) — `undefined` if it has one instead, or has no variants at all. */
export function singleVariantId(raw: RawProduct): number | undefined {
  return sizeOptionIndex(raw.options) < 0 ? raw.variants[0]?.id : undefined;
}

/**
 * The exact variant a size (or `undefined`, for a product with no size
 * dimension) resolves to. `undefined` means "can't tell" (an unrecognised
 * size, or a sizeless product with no variants at all), never a guess.
 * Case-insensitive, matching how every other size comparison in this file
 * (`availabilityOf`, `sizeState`) treats a size label.
 */
export function variantIdFor(raw: RawProduct, size: string | undefined): number | undefined {
  if (!size) return singleVariantId(raw);
  const wanted = size.trim().toLowerCase();
  const hit = Object.entries(variantIdsBySize(raw)).find(([s]) => s.toLowerCase() === wanted);
  return hit?.[1];
}

/**
 * A Shopify cart permalink: visiting this URL adds every line to *that shop's
 * own* cart and carries straight into *their* checkout — a real, long-standing
 * Shopify storefront feature (not something this app builds or runs), the same
 * one the shop's own site would use for a "buy now" link. Verified against all
 * five shops in `SHOPIFY_STORES`: each one creates a genuine checkout session
 * with exactly these variants and quantities — some route through their own
 * domain's checkout, some through Shopify's shared `shop.app` Shop Pay flow,
 * but both are the retailer's real payment infrastructure, not a mock.
 *
 * Whatever payment methods that checkout offers — Apple Pay included, if the
 * shop has it turned on — are the shop's own, not something controlled or
 * guaranteed from here. There is no equivalent single link that pays five
 * different shops in one transaction; each shop is still its own checkout.
 */
export function cartPermalink(store: ShopifyStore, lines: { variantId: number; quantity: number }[]): string | undefined {
  if (lines.length === 0) return undefined;
  const path = lines.map((l) => `${l.variantId}:${Math.max(1, Math.round(l.quantity))}`).join(',');
  return `${storeBase(store)}/cart/${path}`;
}

/**
 * The variant id a *verified* `Product` (see `../product.ts`) resolves to —
 * `product.variantIdsBySize`/`product.singleVariantId`, looked up by its
 * `size` the same case-insensitive way {@link variantIdFor} does. Takes the
 * minimal shape rather than the full `Product` type so this stays a plain
 * function over plain data, not coupled to the catalog layer's imports.
 */
export function variantIdForProduct(product: {
  size?: string;
  variantIdsBySize?: Record<string, number>;
  singleVariantId?: number;
}): number | undefined {
  if (!product.size) return product.singleVariantId;
  if (!product.variantIdsBySize) return undefined;
  const wanted = product.size.trim().toLowerCase();
  const hit = Object.entries(product.variantIdsBySize).find(([s]) => s.toLowerCase() === wanted);
  return hit?.[1];
}

/** The stable catalogue id for a live product — same scheme the snapshot used. */
export function liveIdFor(store: ShopifyStore, raw: RawProduct): string {
  return `cur:${store.domain}:${raw.shopifyId}`;
}

/** Pull the `<handle>` out of a retailer product URL, for revalidating a saved item. */
export function handleFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const m = /\/products\/([^/?#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : undefined;
}

// ---------------------------------------------------------------------------
//  Network
// ---------------------------------------------------------------------------

export class RetailerUnreachable extends Error {
  constructor(readonly domain: string, cause?: unknown) {
    super(`Could not reach ${domain}`);
    this.name = 'RetailerUnreachable';
    this.cause = cause;
  }
}

/** The shop asked us to slow down (429) or had a server error. Retryable. */
export class Throttled extends Error {
  constructor(readonly status: number, readonly retryAfterMs?: number) {
    super(`Shop returned ${status}`);
    this.name = 'Throttled';
  }
}

/** Thrown when the retailer answers clearly that a product is gone. */
export class ProductDelisted extends Error {
  constructor(readonly handle: string) {
    super(`${handle} is no longer listed`);
    this.name = 'ProductDelisted';
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * How hard we're willing to lean on a shop, measured rather than guessed.
 *
 * `products/<handle>.js` is a cached storefront route and is forgiving: 30
 * back-to-back requests completed in 7s with no throttling at all (~230ms each,
 * one transient 502). Four at a time with no enforced gap keeps a screenful of
 * tiles fast without being rude.
 *
 * (`products.json`, the bulk catalogue endpoint, is the opposite — paging it a
 * handful of times earns a `429` with `retry-after: 60`. Nothing here uses it,
 * which is why the discovery index is bundled rather than fetched; see
 * `../README.md`.)
 */
const CONCURRENCY = 4;

type HostLane = { active: number; queue: (() => void)[] };
const lanes = new Map<string, HostLane>();

function laneFor(host: string): HostLane {
  let l = lanes.get(host);
  if (!l) {
    l = { active: 0, queue: [] };
    lanes.set(host, l);
  }
  return l;
}

/**
 * When a shop answers a bulk request with `retry-after: 60`, we do **not** sit
 * and sleep for a minute — a caller waiting on us would just hang. We mark the
 * host cold and fail fast until it expires, so the caller records "couldn't
 * check" immediately and the UI says so.
 */
const coldUntil = new Map<string, number>();

export function isHostCold(host: string, now = Date.now()): boolean {
  return (coldUntil.get(host) ?? 0) > now;
}

/** Test seam — clears throttle state between cases. */
export function resetNetworkState(): void {
  lanes.clear();
  coldUntil.clear();
}

function acquire(l: HostLane, limit: number): Promise<void> {
  if (l.active < limit) {
    l.active += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => l.queue.push(resolve));
}

function release(l: HostLane): void {
  const next = l.queue.shift();
  if (next) next();
  else l.active -= 1;
}

async function requestJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (res.status === 404) throw new ProductDelisted(url);
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get('retry-after'));
      throw new Throttled(res.status, Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** How long we're willing to wait inside one call before giving up and reporting unknown. */
const MAX_INLINE_BACKOFF_MS = 2_000;

async function getJson(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<unknown> {
  const host = hostOf(url);
  if (isHostCold(host)) throw new Throttled(429, (coldUntil.get(host) ?? 0) - Date.now());

  const l = laneFor(host);
  await acquire(l, CONCURRENCY);
  try {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await requestJson(url, timeoutMs);
      } catch (e) {
        lastError = e;
        if (e instanceof ProductDelisted) throw e;
        if (!(e instanceof Throttled)) break;

        const asked = e.retryAfterMs ?? 500 * 2 ** (attempt - 1);
        if (asked > MAX_INLINE_BACKOFF_MS) {
          // Too long to hold a caller for. Go cold and let them report unknown.
          coldUntil.set(host, Date.now() + asked);
          break;
        }
        if (attempt === MAX_ATTEMPTS) break;
        await sleep(asked);
      }
    }
    throw lastError;
  } finally {
    release(l);
  }
}

function hostOf(url: string): string {
  const m = /^https?:\/\/([^/]+)/i.exec(url);
  return m ? m[1].toLowerCase() : url;
}

/**
 * One product as the shop reports it *now*. Throws `ProductDelisted` on a 404.
 *
 * `fresh` adds a throwaway query string so the request skips any cached copy
 * of the route on the way — used to double-check a "sold out" reading before
 * anyone is shown it (see `doRevalidate` in `liveProvider.ts`).
 */
export async function fetchProduct(store: ShopifyStore, handle: string, options?: { fresh?: boolean }): Promise<RawProduct> {
  // With Shroo's server online, ask it rather than the shop: the visitor's
  // browser then only ever talks to Shroo (no IP shared with 20+ shops, and
  // one cached read serves everyone). Without one, read the shop directly.
  const api = liveCheckBase();
  const url = api
    ? `${api}/live/${store.domain}/${encodeURIComponent(handle)}${options?.fresh ? '?fresh=1' : ''}`
    : `${storeBase(store)}/products/${encodeURIComponent(handle)}.js${options?.fresh ? `?shroo=${Date.now()}` : ''}`;
  let body: unknown;
  try {
    body = await getJson(url);
  } catch (e) {
    if (e instanceof ProductDelisted) throw new ProductDelisted(handle);
    throw new RetailerUnreachable(store.domain, e);
  }
  const raw = toRawFromDetail(body);
  if (!raw) throw new RetailerUnreachable(store.domain, new Error('unexpected product shape'));
  return raw;
}

/** The shop's trading currency. Falls back to the configured guess if unreachable. */
export async function fetchCurrency(store: ShopifyStore): Promise<string> {
  // Every shown shop prices in pounds (see SHOPIFY_STORES), and with the
  // server online the browser shouldn't contact shops at all.
  if (store.currency === 'GBP' || catalogApiUrl()) return store.currency;
  try {
    const body: any = await getJson(`https://${store.domain}/meta.json`, 6_000);
    const code = typeof body?.currency === 'string' ? body.currency.trim().toUpperCase() : '';
    return /^[A-Z]{3}$/.test(code) ? code : store.currency;
  } catch {
    return store.currency;
  }
}

export { unknownAvailability };
