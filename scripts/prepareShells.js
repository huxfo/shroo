#!/usr/bin/env node
/**
 * Copies the two dynamic-route shells out of Expo's export into plain paths,
 * after `expo export` and `injectRouteMetadata.js`:
 *
 *   dist/listing/[id].html          -> dist/_shells/listing.html
 *   dist/wardrobe/[category].html   -> dist/_shells/wardrobe.html
 *
 * `public/_redirects` then serves them for every /listing/... and
 * /wardrobe/... URL. Cloudflare Pages (and Netlify) strip `.html` from asset
 * paths and don't like square brackets in a rewrite target, so a plain
 * `/_shells/listing` is the one form both hosts serve reliably. The page's own
 * JS reads the real id from the address bar, so the shell is the same for all.
 *
 * Also copies the not-found page to `dist/404.html`, so unknown paths get a real 404.
 */
const fs = require('fs');
const path = require('path');

const dist = path.resolve(process.argv[2] || 'dist');
const shells = [
  ['listing/[id].html', 'listing.html'],
  ['wardrobe/[category].html', 'wardrobe.html'],
];
fs.mkdirSync(path.join(dist, '_shells'), { recursive: true });
for (const [from, to] of shells) {
  const src = path.join(dist, from);
  if (!fs.existsSync(src)) throw new Error(`prepareShells: ${from} is missing from the export — has the route moved?`);
  fs.copyFileSync(src, path.join(dist, '_shells', to));
}
// Cloudflare Pages serves `404.html` (with a real 404 status) for any path
// that isn't a file, a rewrite or a function. Without it, Pages falls back to
// the home page with a 200, and React then complains the page doesn't match.
const notFound = path.join(dist, '+not-found.html');
if (!fs.existsSync(notFound)) throw new Error('prepareShells: +not-found.html is missing from the export');
fs.copyFileSync(notFound, path.join(dist, '404.html'));
console.log(`prepareShells: wrote ${shells.length} shells to ${path.join(dist, '_shells')}`);
