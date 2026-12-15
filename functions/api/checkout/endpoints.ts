/**
 * GET /api/checkout/endpoints?d=<domain>,<domain> — each shop's Shopify cart
 * endpoint, from the shop's own /.well-known/ucp profile. The browser then
 * makes the carts itself (see constants/universalCheckoutShared.ts). Only
 * listed shops, and only *.myshopify.com answers, which the site's CSP allows.
 */
import { ALL_SHOPIFY_STORES } from '../../../constants/catalog/live/stores';
import type { Context } from '../../_lib/cf';
import { fail } from '../../_lib/http';
import { MAX_SHOPS, myshopifyEndpoint } from '../../_lib/universalCheckout';

const KNOWN_DOMAINS = new Set(ALL_SHOPIFY_STORES.map((s) => s.domain.toLowerCase()));

export async function onRequestGet(ctx: Context): Promise<Response> {
  const raw = new URL(ctx.request.url).searchParams.get('d') ?? '';
  const domains = [...new Set(raw.toLowerCase().split(',').map((d) => d.trim()).filter(Boolean))];
  if (domains.length === 0 || domains.length > MAX_SHOPS || domains.some((d) => !KNOWN_DOMAINS.has(d))) {
    return fail(400, 'invalid_request');
  }
  const found = await Promise.all(domains.map((d) => myshopifyEndpoint(d, fetch)));
  const endpoints: Record<string, string | null> = {};
  domains.forEach((d, i) => (endpoints[d] = found[i]));
  return new Response(JSON.stringify({ endpoints }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600, s-maxage=86400' },
  });
}
