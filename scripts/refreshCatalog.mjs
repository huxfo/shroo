/**
 * Rebuilds the catalogue Shroo searches, from every shop it shows.
 *
 *   node --experimental-strip-types scripts/refreshCatalog.mjs
 *
 * Reads each visible shop's public Shopify `products.json` and writes one file
 * per shop to `public/catalog/<retailerId>.json`, plus `public/catalog/index.json`
 * listing the shops and when each was read. Runs every night from
 * `.github/workflows/refresh-catalog.yml`, so the list of pieces is never more
 * than a day old. Prices and stock a shopper actually sees are still read live
 * from the shop as each piece appears (`functions/api/live`); the prices here
 * only order search results until that live answer arrives.
 *
 * A shop that can't be read keeps yesterday's file rather than vanishing.
 *
 * It also reads each shop's `/.well-known/ucp` profile for where its Shopify
 * buy links live, into `constants/catalog/live/buyEndpoints.json` (see
 * `constants/catalog/live/buyLinks.ts`). A shop whose profile can't be read
 * keeps yesterday's endpoint; one that no longer lists buy links loses it and
 * goes back to the older `/cart` links.
 */

import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buyEndpointFromProfile } from '../constants/catalog/live/buyProfile.ts';
import { genderFromTags } from '../constants/catalog/live/gender.ts';
import { SHOPIFY_STORES, storeBase } from '../constants/catalog/live/stores.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public/catalog');
const MAX_PAGES = 6;
const PER_SHOP = 700;
/**
 * The combined fallback file (`public/curated-products.json`) takes only this
 * many pieces per shop: Cloudflare Pages refuses any single file over 25 MiB,
 * and with 60 shops at 700 pieces the full set is about 30 MB. The website
 * searches the per-shop files, so it still sees every piece.
 */
const COMBINED_PER_SHOP = 200;

async function products(store) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`${storeBase(store)}/products.json?limit=250&page=${page}`, {
      headers: { 'User-Agent': 'Shroo catalogue (+https://shroo.uk/how-it-works)', accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      if (page === 1) throw new Error(`HTTP ${res.status}`);
      break;
    }
    const batch = (await res.json()).products ?? [];
    all.push(...batch);
    if (batch.length < 250) break;
    // Be gentle: small shops rate-limit fast paging.
    await new Promise((r) => setTimeout(r, 1500));
  }
  return all;
}

const SIZE_OPTION = /^(size|taille|waist|shoe size)$/i;
const COLOUR_OPTION = /^(colou?r|couleur)$/i;

export function toEntry(p, store) {
  // Three photos is enough for tiles and the home panels; a product page gets
  // the full gallery from the shop live. Keeps the first-visit download small.
  const images = (p.images ?? []).map((i) => i.src).filter(Boolean).slice(0, 3);
  if (!images.length) return null;
  const variants = p.variants ?? [];
  if (!variants.some((v) => v.available)) return null; // nothing to buy
  const sizeIdx = (p.options ?? []).findIndex((o) => SIZE_OPTION.test(o.name));
  const colourIdx = (p.options ?? []).findIndex((o) => COLOUR_OPTION.test(o.name));
  const sizeOf = (v) => (sizeIdx >= 0 ? v[`option${sizeIdx + 1}`] : undefined);
  const prices = variants.map((v) => Number(v.price)).filter((n) => n > 0);
  const compare = variants.map((v) => Number(v.compare_at_price)).filter((n) => n > 0);
  const price = prices.length ? Math.min(...prices) : undefined;
  // No price above £0: a free gift, an event or a placeholder, not a piece to buy.
  if (price === undefined) return null;
  const was = compare.length && price !== undefined && Math.max(...compare) > price ? Math.max(...compare) : undefined;
  // 'women', 'men', 'unisex' (tagged for both), or nothing — see constants/catalog/live/gender.ts.
  const gender = genderFromTags(p.product_type, p.tags);
  return {
    id: `${store.domain}:${p.id}`,
    brand: store.brand,
    // Words only: some shops put markup in titles ("<b>DREAM</b> Amelie Dress").
    name: p.title.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
    url: `${storeBase(store)}/products/${p.handle}`,
    images,
    type: p.product_type || null,
    createdAt: p.created_at,
    ...(gender ? { gender } : {}),
    ...(price !== undefined
      ? {
          price,
          wasPrice: was ?? null,
          onSale: !!was,
          currency: 'GBP',
          color: colourIdx >= 0 ? variants[0]?.[`option${colourIdx + 1}`] ?? null : null,
          sizes: sizeIdx >= 0 ? [...new Set(variants.map(sizeOf).filter(Boolean))] : [],
          sizesInStock: sizeIdx >= 0 ? [...new Set(variants.filter((v) => v.available).map(sizeOf).filter(Boolean))] : [],
        }
      : {}),
  };
}

/** Pieces that make a poor cover photo for the home page's women / men panels. */
export const NOT_A_COVER = /\b(bra|bralette|brief|thong|knicker|bikini|swim|boxer|sock|cap|hat|bag|wallet|belt|flask|bottle|mug|cup|tumbler|candle|book|poster|print|keyring|sticker|towel|blanket|umbrella|brooch|earring|necklace|bracelet|pin|badge|scarf|glove)s?\b/i;

/**
 * One styled photo each for the home page's women / men panels, picked here so
 * the page can show them straight away instead of after the whole catalogue
 * loads: a piece's third photo (usually the on-location shot), from a shop
 * that sells only that department.
 */
function panelPhotos(shops) {
  const out = {};
  for (const store of SHOPIFY_STORES) {
    if (!store.department || out[store.department] || !shops.some((s) => s.id === store.retailerId)) continue;
    const pieces = JSON.parse(readFileSync(join(DIR, `${store.retailerId}.json`), 'utf8'));
    const p = pieces.find((x) => (x.images?.length ?? 0) >= 3 && !NOT_A_COVER.test(x.name) && (!x.gender || x.gender === store.department));
    if (p) out[store.department] = p.images[2];
  }
  return out;
}

/** Pieces per shop in the starter file. */
export const STARTER_PER_SHOP = 30;
const STARTER_FIELDS = ['id', 'brand', 'name', 'url', 'images', 'type', 'gender', 'createdAt', 'price', 'currency'];

/**
 * A small first file for the website (`public/catalog/starter.json`): each
 * shop's newest pieces, trimmed to what a feed tile needs (one photo; a product page reads its shop's full file), so the home page
 * can show a feed before the full catalogue arrives.
 */
export function starterPieces(shops) {
  return shops.flatMap((s) => {
    const pieces = JSON.parse(readFileSync(join(DIR, s.file), 'utf8'));
    return pieces
      .filter((p) => !NOT_A_COVER.test(p.name ?? ''))
      .sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0))
      .slice(0, STARTER_PER_SHOP)
      .map((p) => ({ ...Object.fromEntries(STARTER_FIELDS.filter((k) => p[k] !== undefined && p[k] !== null).map((k) => [k, p[k]])), images: p.images?.slice(0, 1) }));
  });
}

const BUY_FILE = join(ROOT, 'constants/catalog/live/buyEndpoints.json');

/** The shop's buy-link endpoint; `null` when it lists none; throws when the profile can't be read. */
export async function buyEndpoint(store, fetcher = fetch) {
  const res = await fetcher(`https://${store.domain}/.well-known/ucp`, {
    headers: { accept: 'application/json', 'user-agent': 'shroo/1.0 (+https://shroo.uk)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return buyEndpointFromProfile(await res.json()) ?? null;
}

async function refreshBuyEndpoints() {
  const previous = existsSync(BUY_FILE) ? JSON.parse(readFileSync(BUY_FILE, 'utf8')) : {};
  const next = {};
  for (const store of SHOPIFY_STORES) {
    const domain = store.domain.toLowerCase();
    try {
      const endpoint = await buyEndpoint(store);
      if (endpoint) next[domain] = endpoint;
      console.log(`${store.brand.padEnd(22)} buy links: ${endpoint ?? 'none'}`);
    } catch (e) {
      if (previous[domain]) next[domain] = previous[domain];
      console.warn(`${store.brand.padEnd(22)} buy links: kept yesterday's (${e.message})`);
    }
  }
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BUY_FILE, `${JSON.stringify(sorted, null, 1)}\n`);
}

async function main() {
  await refreshBuyEndpoints();
  const indexFile = join(DIR, 'index.json');
  const previous = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { shops: [] };
  const shops = [];
  for (const store of SHOPIFY_STORES) {
    const file = `${store.retailerId}.json`;
    try {
      const got = (await products(store)).map((p) => toEntry(p, store)).filter(Boolean).slice(0, PER_SHOP);
      if (!got.length) throw new Error('no products');
      writeFileSync(join(DIR, file), JSON.stringify(got));
      shops.push({ id: store.retailerId, file, count: got.length, readAt: new Date().toISOString() });
      console.log(`${store.brand.padEnd(22)} ${got.length}`);
    } catch (e) {
      const old = previous.shops.find((s) => s.id === store.retailerId);
      if (old && existsSync(join(DIR, file))) {
        shops.push(old);
        console.warn(`${store.brand.padEnd(22)} kept yesterday's file (${e.message})`);
      } else {
        console.warn(`${store.brand.padEnd(22)} skipped (${e.message})`);
      }
    }
  }
  // Shops no longer shown leave the catalogue completely.
  const keep = new Set(shops.map((s) => s.file).concat('index.json', 'starter.json'));
  for (const f of readdirSync(DIR)) if (f.endsWith('.json') && !keep.has(f)) unlinkSync(join(DIR, f));
  writeFileSync(join(DIR, 'starter.json'), JSON.stringify(starterPieces(shops)));
  writeFileSync(indexFile, JSON.stringify({ builtAt: new Date().toISOString(), shops, panels: panelPhotos(shops) }, null, 1));
  // The phone app bundles one combined file (`constants/catalog/live/catalogData.ts`); keep it in step.
  const combined = shops.flatMap((s) => JSON.parse(readFileSync(join(DIR, s.file), 'utf8')).slice(0, COMBINED_PER_SHOP));
  writeFileSync(join(ROOT, 'public/curated-products.json'), JSON.stringify(combined));
  if (!shops.length) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
