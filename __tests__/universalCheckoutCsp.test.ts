import { readFileSync } from 'fs';
import { join } from 'path';

// "Buy whole wardrobe" makes each shop's cart from the shopper's browser on
// <shop>.myshopify.com (constants/universalCheckoutShared.ts).
it.each(['public/_headers', 'netlify.toml', 'vercel.json'])('%s lets the browser make shop carts', (file) => {
  const text = readFileSync(join(__dirname, '..', file), 'utf8');
  const connect = /connect-src ([^;]+);/.exec(text)?.[1].split(/\s+/) ?? [];
  expect(connect).toContain('https://*.myshopify.com');
});
