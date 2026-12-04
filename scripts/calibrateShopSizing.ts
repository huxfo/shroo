/**
 * Measures how each shop's sizes run, from the shops' own product
 * descriptions, and writes `constants/fit/shopCalibration.json`.
 *
 * For every shop in `SHOPIFY_STORES` it pages through the public
 * `products.json` catalogue (up to MAX_PAGES × 250 products), reads every
 * "model wears …" statement in the descriptions, and hands them to
 * `constants/fit/calibration.ts` — see that file for the method. Re-run it
 * whenever shops are added or seem to have changed their sizing:
 *
 *   npm run calibrate:sizing
 *
 * Network only — reads public catalogue pages, writes one small JSON file.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { aggregate, collectStatements, MENSWEAR_SHOPS } from '../constants/fit/calibration';
import { garmentOf, type Scale } from '../constants/fit/sizeLabels';

const ROOT = join(__dirname, '..', '..');
const MAX_PAGES = 4;

type Store = { brand: string; domain: string; currency: string };

/** The shop list, read from `shopify.ts` itself so there's one source of truth. */
function stores(): Store[] {
  const src = readFileSync(join(ROOT, 'constants/catalog/live/shopify.ts'), 'utf8');
  const rx = /\{\s*retailerId:\s*'[^']+',\s*brand:\s*(['"])(.+?)\1,\s*domain:\s*'([^']+)',\s*currency:\s*'([A-Z]{3})'\s*\}/g;
  const out: Store[] = [];
  let m: RegExpExecArray | null;
  while ((m = rx.exec(src))) out.push({ brand: m[2], domain: m[3], currency: m[4] });
  return out;
}

type RawProduct = { title: string; body_html?: string; product_type?: string; tags?: string[] | string };

async function fetchProducts(domain: string): Promise<RawProduct[]> {
  const all: RawProduct[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(`https://${domain}/products.json?limit=250&page=${page}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Shroo sizing calibration)' },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) break;
    const body = (await res.json()) as { products?: RawProduct[] };
    const batch = body.products ?? [];
    all.push(...batch);
    if (batch.length < 250) break;
  }
  return all;
}

/** In a womenswear shop, skip anything tagged as menswear (and vice versa). */
function inScale(p: RawProduct, scale: Scale): boolean {
  const tags = (Array.isArray(p.tags) ? p.tags.join(' ') : p.tags ?? '').toLowerCase();
  const meta = `${p.product_type ?? ''} ${tags} ${p.title}`.toLowerCase();
  const mens = /\b(men'?s|mens|male|guys)\b/.test(meta) && !/\bwomen/.test(meta);
  return scale === 'men' ? true : !mens;
}

async function main() {
  const perShop: Record<string, { scale: Scale; indices: number[]; labels: string[] }> = {};
  for (const store of stores()) {
    const scale: Scale = MENSWEAR_SHOPS.has(store.brand) ? 'men' : 'women';
    try {
      const products = (await fetchProducts(store.domain))
        .filter((p) => inScale(p, scale))
        .filter((p) => {
          const g = garmentOf(p.title, { type: p.product_type });
          return g !== 'other' && g !== 'shoe';
        })
        .map((p) => ({ title: p.title, description: p.body_html }));
      const got = collectStatements(products, scale, { currency: store.currency });
      perShop[store.brand] = { scale, ...got };
      console.log(`${store.brand.padEnd(20)} ${String(products.length).padStart(4)} products  ${String(got.indices.length).padStart(4)} model statements`);
    } catch (e) {
      console.log(`${store.brand.padEnd(20)} skipped (${(e as Error).message})`);
    }
  }

  const shops = aggregate(perShop);
  const out = { generatedAt: new Date().toISOString(), shops };
  writeFileSync(join(ROOT, 'constants/fit/shopCalibration.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log('\nshop offsets (size steps; + = runs small, size up):');
  for (const [brand, c] of Object.entries(shops).sort((a, b) => b[1].offset - a[1].offset)) {
    console.log(`  ${brand.padEnd(20)} ${c.offset >= 0 ? '+' : ''}${c.offset.toFixed(2)}   n=${c.samples}  models usually in ${c.typicalModelLabel}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
