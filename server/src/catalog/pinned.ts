import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SHOPIFY_STORES, type ShopifyStore } from '../../../constants/catalog/live/stores.ts';

/**
 * The pieces hand-picked for the website's home page
 * (`constants/editorial/showcase.json`, shared with the app). They must
 * always be in the website's product list, and current — even from a shop
 * too big for the shop-wide read to reach them.
 */
export type PinnedProduct = { id: string; store: ShopifyStore; handle: string };

const SHOWCASE = join(dirname(fileURLToPath(import.meta.url)), '../../../constants/editorial/showcase.json');

export function loadPinned(file = SHOWCASE): PinnedProduct[] {
  const pieces = (JSON.parse(readFileSync(file, 'utf8')) as { pieces: { id: string; url?: string }[] }).pieces;
  return pieces.flatMap((p) => {
    const id = p.id.replace(/^cur:/, '');
    const domain = id.split(':')[0];
    const store = SHOPIFY_STORES.find((s) => s.domain === domain);
    const handle = /\/products\/([^/?#]+)/.exec(p.url ?? '')?.[1];
    return store && handle ? [{ id, store, handle: decodeURIComponent(handle) }] : [];
  });
}
