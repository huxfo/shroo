/**
 * POST /api/checkout/session — one Shopify checkout window for a wardrobe's
 * pieces from several shops. See `functions/_lib/universalCheckout.ts`.
 *
 * Body: { shops: [{ domain, lines: [{ variantId, quantity }] }], cartIds?: string[] }
 * (cartIds: carts the shopper's browser already made, one per shop, same order)
 * Answer: { mode: 'universal', continueUrl } | { mode: 'per-shop', ... } | { mode: 'unavailable', reason }
 */
import { ALL_SHOPIFY_STORES } from '../../../constants/catalog/live/stores';
import type { Context } from '../../_lib/cf';
import { fail, json, readJsonObject, sameOrigin } from '../../_lib/http';
import { createSession, parseCartIds, parseShopCarts } from '../../_lib/universalCheckout';

const KNOWN_DOMAINS = new Set(ALL_SHOPIFY_STORES.map((s) => s.domain.toLowerCase()));

export async function onRequestPost(ctx: Context): Promise<Response> {
  if (!sameOrigin(ctx.request)) return fail(403, 'forbidden');
  const body = await readJsonObject(ctx.request, 32_000);
  const shops = parseShopCarts(body?.shops, KNOWN_DOMAINS);
  if (!shops) return fail(400, 'invalid_request');

  const origin = new URL(ctx.request.url).origin;
  const result = await createSession(shops, {
    clientId: ctx.env.SHOPIFY_CATALOG_CLIENT_ID,
    clientSecret: ctx.env.SHOPIFY_CATALOG_CLIENT_SECRET,
    profileUrl: `${origin}/ucp/agent-profile.json`,
    buyerIp: ctx.request.headers.get('cf-connecting-ip') ?? undefined,
    cartIds: body?.cartIds === undefined ? null : parseCartIds(body.cartIds, shops.length),
  });
  return json(result);
}
