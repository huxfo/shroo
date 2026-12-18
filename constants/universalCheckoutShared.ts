import { Platform } from 'react-native';

import { storeDomainForBuyHost } from '@/constants/catalog/live/buyLinks';

/**
 * "Buy whole wardrobe" as one checkout: Shopify's Universal Checkout puts
 * every shop's pieces in one checkout window, paid once with Shop Pay, and
 * each shop still gets its own order and money. The session is made on
 * Shroo's server (`functions/api/checkout/session.ts`), which needs Shroo's
 * Shopify key; until that's set up, this answers "unavailable" and the
 * wardrobe opens each shop's checkout in turn instead.
 *
 * Opening the window is in `universalCheckout.web.ts` (website only);
 * `universalCheckout.ts` is the phone app's stand-in.
 */

export type ShopLines = { domain: string; lines: { variantId: number; quantity: number }[] };

/**
 * Reads a shop's cart link back into lines: the older
 * `https://<shop>/cart/<variant>:<qty>,...` or Shopify's newer buy link
 * `<endpoint>/buy/<variant>:<qty>,...` (see `constants/catalog/live/buyLinks.ts`),
 * whose host is mapped back to the shop's own domain.
 */
export function linesFromCartLink(url: string): ShopLines | undefined {
  try {
    const u = new URL(url);
    const cart = /^\/cart\/([0-9:,]+)$/.exec(u.pathname);
    const buy = cart ? null : /\/buy\/([0-9:,]+)$/.exec(u.pathname);
    const m = cart ?? buy;
    if (!m) return undefined;
    const domain = buy ? storeDomainForBuyHost(u.hostname) : u.hostname.toLowerCase();
    if (!domain) return undefined;
    const lines = m[1]
      .split(',')
      .map((part) => part.split(':').map(Number))
      .filter(([id, qty]) => Number.isSafeInteger(id) && id > 0)
      .map(([id, qty]) => ({ variantId: id, quantity: Number.isInteger(qty) && qty > 0 ? qty : 1 }));
    return lines.length ? { domain, lines } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Makes a shop's cart from the shopper's own browser, on the shop's
 * *.myshopify.com cart endpoint (Shopify lets other sites call it, and the
 * site's CSP allows it). Shopify throttles the same call from Shroo's server,
 * which shares Cloudflare's addresses with many sites.
 */
export async function browserCart(
  shop: ShopLines,
  endpoint: string,
  profileUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (!/^https:\/\/[a-z0-9-]+\.myshopify\.com\/api\/ucp\/mcp$/.test(endpoint)) return null;
  try {
    const res = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        id: 1,
        params: {
          name: 'create_cart',
          arguments: {
            meta: { 'ucp-agent': { profile: profileUrl } },
            cart: {
              line_items: shop.lines.map((l) => ({ quantity: l.quantity, item: { id: `gid://shopify/ProductVariant/${l.variantId}` } })),
              context: { address_country: 'GB' },
              attribution: { utm_source: 'shroo', utm_medium: 'referral', utm_campaign: 'universal' },
            },
          },
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.result?.isError) return null;
    const content = data?.result?.structuredContent;
    const id = content?.cart?.id ?? content?.id;
    return typeof id === 'string' && id.startsWith('gid://shopify/Cart/') ? id : null;
  } catch {
    return null;
  }
}

/** A one-window checkout for these shops, or null to use the per-shop flow. */
export async function prepareUniversalCheckout(
  shops: ShopLines[],
  platform: string = Platform.OS,
  fetcher: typeof fetch | undefined = typeof fetch === 'undefined' ? undefined : fetch,
): Promise<string | null> {
  if (platform !== 'web' || shops.length < 2 || !fetcher) return null;
  try {
    const origin = typeof location === 'undefined' ? 'https://shroo.uk' : location.origin;
    let cartIds: (string | null)[] | undefined;
    try {
      const found = await fetcher(`/api/checkout/endpoints?d=${shops.map((s) => encodeURIComponent(s.domain)).join(',')}`);
      const endpoints: Record<string, string | null> = found.ok ? ((await found.json())?.endpoints ?? {}) : {};
      const profile = `${origin}/ucp/agent-profile.json`;
      const made = await Promise.all(shops.map((s) => browserCart(s, endpoints[s.domain] ?? '', profile, fetcher)));
      if (made.every(Boolean)) cartIds = made;
    } catch {
      // the server tries itself
    }
    const res = await fetcher('/api/checkout/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shops, cartIds }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.mode === 'universal' && typeof data.continueUrl === 'string' ? data.continueUrl : null;
  } catch {
    return null;
  }
}

export type UniversalOptions = {
  shopCount: number;
  items: number;
  valueMinor?: number;
  /** Fires once per shop whose order went through. */
  onShopComplete?: () => void;
  /** The window closed; how many shops' orders went through. */
  onClose?: (completedShops: number) => void;
  /** Couldn't open at all: fall back to the per-shop flow. */
  onUnavailable?: () => void;
};
