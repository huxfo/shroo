#!/usr/bin/env node
/**
 * Per-route `<title>` / description / canonical / OG / Twitter / robots for
 * the static web export — run once, after `expo export`, over the files in
 * `dist/`.
 *
 * Why this exists rather than Expo Router's own mechanism: this project is
 * on Expo SDK 57, where per-route static metadata (`generateMetadata()`) does
 * not exist yet — confirmed against Expo's own docs; it ships in SDK 58.
 * `expo-router/head`'s `<Head>` doesn't reach the pre-rendered HTML either —
 * see `app/+html.tsx`'s own doc comment, which verified that empirically.
 * `+html.tsx` runs once, globally, with no per-route information at all (no
 * DOM, no router context) — it can only emit one shared `<head>`. This script
 * is the only remaining way to give each exported HTML file its own, accurate
 * title/description/canonical in time for a non-JS crawler or link-unfurler
 * to see it, which is the entire point: those bots read the static file
 * byte-for-byte and never run the JS that would otherwise fix this up
 * client-side.
 *
 * `ROUTES` is the single source of truth. `index: false` means two things
 * together, deliberately redundant with `public/sitemap.xml` and
 * `public/robots.txt` rather than relying on any one of the three:
 *   - adds `<meta name="robots" content="noindex, nofollow">`
 *   - is never the route sitemap.xml or robots.txt should list as crawlable
 *
 * Auth/account/wardrobe/checkout pages are `index: false` — they're real,
 * reachable pages, just not ones worth a search engine sending anyone to
 * (no unique public content, and search traffic landing cold on a sign-in
 * form or someone else's checkout is actively bad). Dynamic routes
 * (`listing/[id]`, `wardrobe/[category]`) have no per-param pre-rendering —
 * the exported file is the same generic shell regardless of which id/
 * category a real request's rewrite rule points at (see `vercel.json`/
 * `netlify.toml`), so a specific canonical URL would be actively wrong; they
 * stay `index: false` with no canonical tag at all rather than guess one.
 */

const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://shroo.uk';

/**
 * How many shops the site reads — counted from the store list's source, one
 * `domain:` per shop. The list lives in `stores.ts` (it used to be inline in
 * `shopify.ts`, which now only re-exports it — so both are read, and a count
 * of zero is treated as "the list moved again" rather than written into the
 * home page's description as "0 retailers").
 */
function countShopifyStores(repoRoot, distDir) {
  // The catalogue index lists exactly the shops on show (scripts/refreshCatalog.mjs).
  const shops = readCatalogShops(repoRoot, distDir);
  if (shops.length) return shops.length;
  let count = 0;
  for (const file of ['constants/catalog/live/stores.ts', 'constants/catalog/live/shopify.ts']) {
    const full = path.join(repoRoot, file);
    if (!fs.existsSync(full)) continue;
    // Only shops priced in pounds are shown (see SHOPIFY_STORES in stores.ts).
    count += (fs.readFileSync(full, 'utf8').match(/domain: ['"][^'"]+['"], currency: ['"]GBP['"]/g) || []).length;
  }
  if (count === 0) throw new Error('injectRouteMetadata: found no shops in constants/catalog/live — has the store list moved?');
  return count;
}

/** The shops on show, `{ id, brand }`, from the catalogue index and each shop's file. */
function readCatalogShops(repoRoot, distDir) {
  for (const dir of [distDir && path.join(distDir, 'catalog'), path.join(repoRoot, 'public/catalog')].filter(Boolean)) {
    const indexFile = path.join(dir, 'index.json');
    if (!fs.existsSync(indexFile)) continue;
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    return (index.shops || []).map((s) => {
      let brand = s.id;
      try {
        brand = JSON.parse(fs.readFileSync(path.join(dir, s.file), 'utf8'))[0]?.brand || s.id;
      } catch {}
      return { id: s.id, brand };
    });
  }
  return [];
}

/** A shop's own page (`shops/<id>.html`), pre-rendered once per shop. */
function shopMeta(routeKey, shops) {
  const id = routeKey.slice('/shops/'.length);
  const brand = shops.find((s) => s.id === id)?.brand || id;
  return {
    title: `${brand} — Shroo`,
    description: `Shop ${brand} on Shroo, alongside independent UK clothing shops. Prices and stock are checked live with ${brand}, and you buy on their own site.`,
    index: true,
    canonicalPath: routeKey,
  };
}

/** The home description is the one piece of copy that actually goes stale — built from the live store count, never a hand-typed list of names. */
// Matches SEARCH_DESCRIPTION in constants/positioning.ts: the line under
// "shroo" in Google. Too short a description and Google quotes page text instead.
function homeDescription() {
  return 'shop every retailer in one place. search clothes from independent UK shops, compare live prices, build your wardrobe and buy it all in one go.';
}
// Matches SHARE_LINE in constants/positioning.ts (Sam's words for a shared link).
const HOME_SHARE_LINE = 'shop every retailer in one place';

/**
 * path -> { title, description, index, canonicalPath }. `canonicalPath`
 * defaults to the key itself; only differs for a route-group export
 * artifact (`(tabs)/index.html` etc. — see below).
 */
function buildRoutes(retailerCount) {
  return withDefaultCanonicalPaths({
    '/': { title: 'shroo', description: homeDescription(retailerCount), shareDescription: HOME_SHARE_LINE, index: true },
    '/search': {
      title: 'Search — Shroo',
      description: 'Search independent UK clothing shops in one place, with prices and stock checked live with each shop.',
      index: true,
    },
    '/style': {
      title: 'Your fit and style — Shroo',
      description:
        "Describe how you dress and your body type so Shroo can tailor what it shows you — stored on your device only, never shared.",
      index: true,
    },
    '/privacy': {
      title: 'Privacy — Shroo',
      description: "What Shroo stores, what it shares, and what never leaves your device.",
      index: true,
    },
    '/contact': { title: 'Contact — Shroo', description: 'Get in touch with Shroo.', index: true },
    '/list-your-shop': {
      title: 'List your shop — Shroo',
      description: 'Run an independent UK clothing shop? Apply to be listed on Shroo, alongside other small shops in one place.',
      index: true,
    },
    '/models': { title: 'Be in a shroo ad — Shroo', description: 'Sign up to be in a shroo advert. No agency, no photos needed.', index: true },
    '/join': { title: 'Get the emails — Shroo', description: 'New independent UK shops as they join Shroo, Manchester first.', index: true },
    '/about': {
      title: 'About — Shroo',
      description: 'Shroo puts independent UK clothing shops in one place, Manchester first. You find the piece here; you buy it from the shop that sells it.',
      index: true,
    },
    '/how-it-works': {
      title: 'How it works — Shroo',
      description: "Search independent UK shops at once, see live prices and stock, build an outfit, then buy on each shop's own site.",
      index: true,
    },
    '/faq': {
      title: 'Questions — Shroo',
      description: 'Buying, prices, the shops Shroo searches, your wardrobe and what is kept where.',
      index: true,
    },
    '/terms': { title: 'Terms of use — Shroo', description: 'How using Shroo works, in plain words.', index: true },
    '/shops': {
      title: 'The shops — Shroo',
      description: `Every independent UK shop on Shroo, Manchester first: ${retailerCount} shops, with live prices and stock, and you buy direct from each one.`,
      index: true,
    },
    '/shops/index': {
      title: 'The shops — Shroo',
      description: `Every independent UK shop on Shroo, Manchester first: ${retailerCount} shops, with live prices and stock, and you buy direct from each one.`,
      index: true,
      canonicalPath: '/shops',
    },
    '/cookies': { title: 'Cookies — Shroo', description: 'What the Shroo website keeps in your browser, and why.', index: true },
    '/shop/all': {
      title: 'Shop everything — Shroo',
      description: `Every piece from ${retailerCount} independent UK shops in one place, with prices and stock checked live with each one.`,
      index: true,
    },
    '/shop/women': {
      title: 'Shop women — Shroo',
      description: "Women's clothes from independent UK shops, in one place, with prices and stock checked live with each one.",
      index: true,
    },
    '/shop/men': {
      title: 'Shop men — Shroo',
      description: "Men's clothes from independent UK shops, in one place, with prices and stock checked live with each one.",
      index: true,
    },

    '/sign-in': { title: 'Sign in — Shroo', description: 'Sign in to your Shroo account.', index: false },
    '/sign-up': { title: 'Sign up — Shroo', description: 'Create a Shroo account.', index: false },
    '/reset-password': {
      title: 'Reset your password — Shroo',
      description: 'Reset the password for your Shroo account.',
      index: false,
    },
    '/account': { title: 'Account — Shroo', description: 'Manage your Shroo account.', index: false },
    '/profile': { title: 'Your profile — Shroo', description: 'Your Shroo profile.', index: false },
    '/profile-add': { title: 'Add to your profile — Shroo', description: 'Add to your Shroo profile.', index: false },
    '/profile-edit': { title: 'Edit your profile — Shroo', description: 'Edit your Shroo profile.', index: false },
    '/checkout': {
      title: 'Shopping list — Shroo',
      description: "Everything you have saved on Shroo, shop by shop, ready to buy on each shop's own site.",
      index: false,
    },
    '/wardrobe': { title: 'Wardrobe — Shroo', description: 'Everything you have saved on Shroo.', index: false },
    '/_sitemap': { title: 'Sitemap — Shroo', description: 'Expo Router route index.', index: false },
    '/+not-found': { title: 'Page not found — Shroo', description: 'That page does not exist on Shroo.', index: false },

    // Dynamic routes: no per-param pre-rendering, so no real canonical URL exists for the static file itself.
    '/listing/[id]': { title: 'Listing — Shroo', description: 'A product on Shroo.', index: false, noCanonical: true },
    '/shops/[id]': { title: 'Shop — Shroo', description: 'An independent shop on Shroo.', index: false, noCanonical: true },
    '/wardrobe/[category]': {
      title: 'Your wardrobe — Shroo',
      description: 'Everything you have saved on Shroo.',
      index: false,
      noCanonical: true,
    },

    // Route-group export artifacts — not a real reachable URL (the path
    // literally contains "(tabs)"), present only because the static
    // exporter writes one file per route-tree node. Canonicalise to the
    // real path rather than index them as if they were their own page.
    '/(tabs)': { title: 'shroo', description: homeDescription(retailerCount), index: false, canonicalPath: '/' },
    '/(tabs)/profile': { title: 'Your profile — Shroo', description: 'Your Shroo profile.', index: false, canonicalPath: '/profile' },
    '/(tabs)/wardrobe': {
      title: 'Wardrobe — Shroo',
      description: 'Everything you have saved on Shroo.',
      index: false,
      canonicalPath: '/wardrobe',
    },
  });
}

/** Fills in each route's own key as its default `canonicalPath` — only the route-group artifacts above need an override. */
function withDefaultCanonicalPaths(table) {
  for (const [key, meta] of Object.entries(table)) {
    if (meta.canonicalPath === undefined) meta.canonicalPath = key;
  }
  return table;
}

/** Exported `dist/` filename -> the route key in `buildRoutes()`. */
function routeKeyForFile(relPath) {
  const noExt = relPath.replace(/\.html$/, '');
  if (noExt === 'index') return '/';
  if (noExt === '(tabs)/index') return '/(tabs)';
  return `/${noExt}`;
}

/**
 * A story page (`story/<id>.html`) is pre-rendered once per story, so unlike
 * a listing it does have a real URL of its own — but there's one per story,
 * so they can't be listed in `buildRoutes()`. The title is read back out of
 * the page's own headline. `index: false`: the page is a headline and a link
 * out to someone else's article, not something to send a search engine to.
 */
function storyMeta(routeKey, html) {
  const headline = (html.match(/<h1[^>]*>([^<]+)<\/h1>/) || [])[1];
  const title = headline ? unescapeHtml(headline).trim() : 'Story';
  return {
    title: `${title} — Shroo`,
    description: 'A story on Shroo — the headline, where it is from, and pieces to go with it. The full story is on the publisher’s own site.',
    index: false,
    canonicalPath: routeKey,
  };
}

function unescapeHtml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
}

function escapeHtmlAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Rewrites one HTML document's <head> metadata in place. Pure string transform — no DOM. */
function applyMetadataToHtml(html, meta) {
  const esc = escapeHtmlAttr;
  let out = html;

  // The template always emits a reserved, empty `<title data-rh="true">`
  // ahead of the real one — meant for `expo-router/head`'s `<Head>` to fill
  // client-side, which nothing in this app ever uses. Leaving it in is what
  // caused the real bug: with two <title> tags present, Safari (at least)
  // doesn't reliably fall back to the real one and shows the bare URL in
  // the tab instead. Deleted outright so exactly one <title> survives.
  out = out.replace(/<title[^>]*><\/title>/g, '');
  // The tab itself is all lower case with a "·", matching what app/_layout.tsx
  // sets after load; link previews (og/twitter below) keep the full title.
  const tabTitle = meta.title.replace(/ — Shroo$/, ' · shroo').toLowerCase();
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(tabTitle)}</title>`);

  out = out.replace(/<meta name="description" content="[^"]*"\/>/, `<meta name="description" content="${esc(meta.description)}"/>`);
  out = out.replace(/<meta property="og:title" content="[^"]*"\/>/, `<meta property="og:title" content="${esc(meta.title)}"/>`);
  out = out.replace(
    /<meta property="og:description" content="[^"]*"\/>/,
    `<meta property="og:description" content="${esc(meta.shareDescription ?? meta.description)}"/>`,
  );
  out = out.replace(/<meta name="twitter:title" content="[^"]*"\/>/, `<meta name="twitter:title" content="${esc(meta.title)}"/>`);
  out = out.replace(
    /<meta name="twitter:description" content="[^"]*"\/>/,
    `<meta name="twitter:description" content="${esc(meta.shareDescription ?? meta.description)}"/>`,
  );

  const canonicalPath = meta.canonicalPath ?? null;
  if (meta.noCanonical) {
    out = out.replace(/<link rel="canonical" href="[^"]*"\/>/, '');
    out = out.replace(/<meta property="og:url" content="[^"]*"\/>/, '');
  } else {
    const fullUrl = `${SITE_URL}${canonicalPath ?? ''}`;
    out = out.replace(/<link rel="canonical" href="[^"]*"\/>/, `<link rel="canonical" href="${esc(fullUrl)}"/>`);
    out = out.replace(/<meta property="og:url" content="[^"]*"\/>/, `<meta property="og:url" content="${esc(fullUrl)}"/>`);
  }

  if (!meta.index) {
    if (/<meta name="robots"/.test(out)) {
      out = out.replace(/<meta name="robots" content="[^"]*"\/>/, '<meta name="robots" content="noindex, nofollow"/>');
    } else {
      out = out.replace('</head>', '<meta name="robots" content="noindex, nofollow"/></head>');
    }
  }

  return out;
}

function run(distDir, repoRoot) {
  const retailerCount = countShopifyStores(repoRoot, distDir);
  const routes = buildRoutes(retailerCount);
  const shops = readCatalogShops(repoRoot, distDir);

  const htmlFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) htmlFiles.push(path.relative(distDir, full));
    }
  })(distDir);

  let changed = 0;
  let skipped = [];
  for (const rel of htmlFiles) {
    const key = routeKeyForFile(rel.split(path.sep).join('/'));
    const full = path.join(distDir, rel);
    const html = fs.readFileSync(full, 'utf8');
    const meta =
      routes[key] ?? (key.startsWith('/story/') ? storyMeta(key, html) : key.startsWith('/shops/') && key !== '/shops/[id]' ? shopMeta(key, shops) : undefined);
    if (!meta) {
      skipped.push(rel);
      continue;
    }
    fs.writeFileSync(full, applyMetadataToHtml(html, meta), 'utf8');
    changed++;
  }

  // Every shop's page goes in the sitemap, so search engines find the shops themselves.
  const sitemap = path.join(distDir, 'sitemap.xml');
  if (fs.existsSync(sitemap) && shops.length) {
    const urls = ['/shops', ...shops.map((s) => `/shops/${s.id}`)]
      .map((p) => `  <url>\n    <loc>${SITE_URL}${p}</loc>\n    <changefreq>daily</changefreq>\n  </url>\n`)
      .join('');
    fs.writeFileSync(sitemap, fs.readFileSync(sitemap, 'utf8').replace('</urlset>', `${urls}</urlset>`));
  }

  console.log(`injectRouteMetadata: updated ${changed} file(s).`);
  if (skipped.length) {
    console.log(`injectRouteMetadata: no metadata entry for ${skipped.length} file(s) — left untouched:`, skipped);
  }
}

module.exports = { buildRoutes, routeKeyForFile, applyMetadataToHtml, countShopifyStores, homeDescription, storyMeta, shopMeta, readCatalogShops };

if (require.main === module) {
  const distDir = path.resolve(process.argv[2] || 'dist');
  const repoRoot = path.resolve(__dirname, '..');
  run(distDir, repoRoot);
}
