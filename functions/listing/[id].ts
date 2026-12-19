/**
 * Cloudflare Pages Function: `/listing/<id>`, every product page.
 *
 * Serves the same page shell `public/_redirects` used to (a Function on a
 * route replaces the redirect rule for it), with that piece's own name, shop,
 * price and photo in the link preview tags, so a product shared on WhatsApp,
 * iMessage or Instagram shows the piece, not a generic Shroo card.
 *
 * Reads the piece from the nightly catalogue file for its shop without parsing
 * the whole file (some are close to 1 MB), and serves the plain shell whenever
 * anything about the lookup fails. See `functions/_lib/preview.ts`.
 */
import { pieceFromCatalog, withPreview, withSiteHeaders } from '../_lib/preview';
import { SHOPIFY_STORES } from '../../constants/catalog/live/stores';

type Ctx = {
  request: Request;
  params: { id: string | string[] };
  env: { ASSETS: { fetch(input: Request | string): Promise<Response> } };
};

export async function onRequestGet(ctx: Ctx): Promise<Response> {
  const url = new URL(ctx.request.url);
  const shell = await ctx.env.ASSETS.fetch(new Request(new URL('/_shells/listing', url.origin)));
  if (!shell.ok) return shell;
  let html = await shell.text();
  try {
    const id = decodeURIComponent(Array.isArray(ctx.params.id) ? ctx.params.id.join('/') : ctx.params.id);
    const [, domain, shopifyId] = id.split(':');
    const store = domain ? SHOPIFY_STORES.find((s) => s.domain.toLowerCase() === domain.toLowerCase()) : undefined;
    if (store && shopifyId) {
      const file = await ctx.env.ASSETS.fetch(new Request(new URL(`/catalog/${store.retailerId}.json`, url.origin)));
      const piece = file.ok ? pieceFromCatalog(await file.text(), `${store.domain}:${shopifyId}`) : undefined;
      if (piece) html = withPreview(html, piece, url.origin + url.pathname);
    }
  } catch {
    // A preview is a nice-to-have: the page itself must always load.
  }
  return new Response(html, { status: 200, headers: withSiteHeaders(shell.headers) });
}
