/**
 * Adds (or refreshes) shops in the bundled catalogue capture,
 * `public/curated-products.json`, from their public Shopify `products.json`.
 *
 *   node scripts/captureShops.mjs "Represent=representclo.com" "Oi Polloi=www.oipolloi.com"
 *
 * Each argument is `Brand name=domain` (the brand must match the shop's
 * entry in `constants/catalog/live/shopify.ts`). Replaces that brand's
 * existing entries; leaves every other shop untouched. Writes the same shape
 * the capture already uses — the app only ever *shows* prices a shop confirms
 * live; the captured price here is for ordering search results.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'public/curated-products.json');
const MAX_PAGES = 6;
const PER_SHOP = 700;

async function products(domain) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`https://${domain}/products.json?limit=250&page=${page}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Shroo catalogue)' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) break;
    const batch = (await res.json()).products ?? [];
    all.push(...batch);
    if (batch.length < 250) break;
  }
  return all;
}

const SIZE_OPTION = /^(size|taille|waist|shoe size)$/i;
const COLOUR_OPTION = /^(colou?r|couleur)$/i;

function toEntry(p, brand, domain) {
  const images = (p.images ?? []).map((i) => i.src).filter(Boolean).slice(0, 6);
  if (!images.length) return null;
  const variants = p.variants ?? [];
  const sizeIdx = (p.options ?? []).findIndex((o) => SIZE_OPTION.test(o.name));
  const colourIdx = (p.options ?? []).findIndex((o) => COLOUR_OPTION.test(o.name));
  const sizeOf = (v) => (sizeIdx >= 0 ? v[`option${sizeIdx + 1}`] : undefined);
  const prices = variants.map((v) => Number(v.price)).filter((n) => n > 0);
  const compare = variants.map((v) => Number(v.compare_at_price)).filter((n) => n > 0);
  const price = prices.length ? Math.min(...prices) : undefined;
  const was = compare.length && price !== undefined && Math.max(...compare) > price ? Math.max(...compare) : undefined;
  const tags = (Array.isArray(p.tags) ? p.tags.join(' ') : p.tags ?? '').toLowerCase();
  const meta = `${p.product_type ?? ''} ${tags}`;
  const gender = /\bwom[ae]n'?s?\b|\bladies\b/.test(meta) ? 'women' : /\bm[ae]n'?s?\b/.test(meta) ? 'men' : undefined;
  return {
    id: `${domain}:${p.id}`,
    brand,
    name: p.title.trim(),
    url: `https://${domain}/products/${p.handle}`,
    image: images[0],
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

const capture = JSON.parse(readFileSync(FILE, 'utf8'));
for (const arg of process.argv.slice(2)) {
  const [brand, domain] = arg.split('=');
  const got = (await products(domain)).map((p) => toEntry(p, brand, domain)).filter(Boolean).slice(0, PER_SHOP);
  const before = capture.length;
  for (let i = capture.length - 1; i >= 0; i--) if (capture[i].brand === brand) capture.splice(i, 1);
  capture.push(...got);
  console.log(`${brand.padEnd(20)} ${got.length} products (replaced ${before - (capture.length - got.length)})`);
}
writeFileSync(FILE, JSON.stringify(capture));
