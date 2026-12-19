/**
 * Link-preview tags for one product page (`functions/listing/[id].ts`).
 */

export type PreviewPiece = { name: string; brand: string; image?: string; price?: number };

/**
 * One piece from a shop's catalogue file (`public/catalog/<shop>.json`, written
 * by `scripts/refreshCatalog.mjs` as compact JSON, one object per piece, `id`
 * first). Finds the piece's own object by text and parses only that, so a
 * large file costs a string search, not a full parse.
 */
export function pieceFromCatalog(text: string, rowId: string): PreviewPiece | undefined {
  const start = text.indexOf(`{"id":${JSON.stringify(rowId)}`);
  if (start < 0) return undefined;
  const next = text.indexOf('},{"id":', start);
  const end = next >= 0 ? next + 1 : text.lastIndexOf('}') + 1;
  const row = JSON.parse(text.slice(start, end)) as Record<string, unknown>;
  const name = typeof row.name === 'string' ? row.name.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
  const brand = typeof row.brand === 'string' ? row.brand : '';
  if (!name || !brand) return undefined;
  const images = Array.isArray(row.images) ? row.images : [];
  const image = typeof images[0] === 'string' && images[0].startsWith('https://') ? images[0] : undefined;
  const price = typeof row.price === 'number' && row.price > 0 ? row.price : undefined;
  return { name, brand, image, price };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A Shopify CDN photo at a size link previews like; other hosts are left as they are. */
function previewImage(src: string): string {
  try {
    const u = new URL(src);
    if (u.hostname === 'cdn.shopify.com' || u.pathname.includes('/cdn/shop/')) u.searchParams.set('width', '1200');
    return u.toString();
  } catch {
    return src;
  }
}

/** The shell's title, description and preview tags, rewritten for this piece. */
export function withPreview(html: string, piece: PreviewPiece, pageUrl: string): string {
  const price = piece.price !== undefined ? `£${piece.price.toFixed(2)}` : undefined;
  const title = `${piece.name} · ${piece.brand}`;
  const description = [price, `at ${piece.brand}`].filter(Boolean).join(' ');
  const meta = (attr: 'name' | 'property', key: string, value: string) => {
    const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${esc(value)}"/>`;
    html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', `${tag}</head>`);
  };
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(`${title} · shroo`.toLowerCase())}</title>`);
  meta('name', 'description', description);
  meta('property', 'og:type', 'product');
  meta('property', 'og:title', title);
  meta('property', 'og:description', description);
  meta('property', 'og:url', pageUrl);
  meta('name', 'twitter:title', title);
  meta('name', 'twitter:description', description);
  if (piece.image) {
    const img = previewImage(piece.image);
    meta('property', 'og:image', img);
    meta('name', 'twitter:image', img);
    // The shop's photo isn't the 1200x630 Shroo card the shell describes.
    html = html.replace(/<meta property="og:image:(width|height)" content="[^"]*"\s*\/?>/g, '');
  }
  return html;
}

/**
 * The security headers `public/_headers` gives every page. Cloudflare doesn't
 * apply that file to a Function's own response, so they're copied from the
 * shell's response, with this block as the fallback; a test keeps the two in
 * step (`__tests__/functions/listingPreview.test.ts`).
 */
export const SITE_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'sha256-67fhrP0+BkBqmgGGXTtgiVO/9EQs3QruYNU/7fnRkI8=' https://*.clerk.accounts.dev https://clerk.shroo.uk https://challenges.cloudflare.com https://*.protect.clerk.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://api.shroo.uk https://*.onrender.com https://representclo.com https://www.privatewhitevc.com https://www.oipolloi.com https://punkrockshop.co.uk https://rollersnakes.co.uk https://www.disturbia.co.uk https://www.jigsaw-online.com https://www.katesclothing.co.uk https://www.killstar.com https://www.percivalclo.com https://*.clerk.accounts.dev https://clerk.shroo.uk https://*.protect.clerk.com:* https://*.myshopify.com; frame-src https://challenges.cloudflare.com https://*.protect.clerk.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
};

export function withSiteHeaders(from: Headers): Headers {
  const out = new Headers(from);
  out.delete('content-length');
  out.delete('etag');
  out.set('content-type', 'text/html; charset=utf-8');
  out.set('cache-control', 'public, max-age=0, must-revalidate');
  for (const [k, v] of Object.entries(SITE_HEADERS)) if (!out.has(k)) out.set(k, v);
  return out;
}
