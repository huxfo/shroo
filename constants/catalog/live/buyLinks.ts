/**
 * Shopify's newer buy links ("cart and checkout permalinks" over UCP):
 *
 *   {endpoint}/{variant}:{qty},{variant}:{qty}?buyer/email=…&attribution/utm_source=shroo
 *
 * https://shopify.dev/docs/agents/carts-and-checkout/permalinks
 *
 * Like the older `/cart/{variant}:{qty}` links they open the shop's own
 * checkout with the pieces already in it, and need nothing from the shop.
 * On top of that they can fill in the shopper's details (email, delivery
 * country) and carry an attribution block that Shopify records against the
 * order, so the shop sees the order came from Shroo.
 *
 * Each shop says where its buy links live in its own `/.well-known/ucp`
 * profile (capability `dev.ucp.shopping.permalink`, `config.endpoint`).
 * Shopify asks for that endpoint to be used exactly as listed, so it is read
 * every night by `scripts/refreshCatalog.mjs` into `./buyEndpoints.json`, and
 * a shop with no endpoint there keeps the older `/cart` link.
 *
 * Things the older links did that these don't: cart attributes and notes.
 * Shopify ignores anything it doesn't know on a buy link, so the old
 * `attributes[source]=shroo` tag isn't sent; `attribution/utm_*` replaces it.
 */

import { buyLinkFields, type BuyerDetails } from '@/constants/buyerDetails';

import ENDPOINTS from './buyEndpoints.json';
import { cleanEndpoint } from './buyProfile';

export { BUY_CAPABILITY, buyEndpointFromProfile } from './buyProfile';

/** Shroo's own domain, sent as the referring domain on every buy link. */
const REFERRING_DOMAIN = 'shroo.uk';
/** Shroo only lists UK shops priced in pounds, so checkout starts on UK delivery. */
const COUNTRY = 'GB';
/** Shopify sends a link over this many bytes to the shop's home page instead. */
export const MAX_BUY_LINK_BYTES = 2048;

/** Every shop's buy-link endpoint, by its storefront domain (lower case). */
export const BUY_ENDPOINTS: Readonly<Record<string, string>> = ENDPOINTS as Record<string, string>;

/** The shop a buy-link endpoint host belongs to (it can differ from the storefront domain). */
export function storeDomainForBuyHost(host: string, endpoints: Readonly<Record<string, string>> = BUY_ENDPOINTS): string | undefined {
  const h = host.toLowerCase();
  if (endpoints[h]) return h;
  for (const [domain, endpoint] of Object.entries(endpoints)) {
    try {
      if (new URL(endpoint).hostname.toLowerCase() === h) return domain;
    } catch {
      /* skip */
    }
  }
  return undefined;
}

/** Every host a buy link can point at, for deciding which links are a listed shop's. */
export function buyHosts(endpoints: Readonly<Record<string, string>> = BUY_ENDPOINTS): string[] {
  return Object.values(endpoints).flatMap((e) => {
    try {
      return [new URL(e).hostname.toLowerCase()];
    } catch {
      return [];
    }
  });
}

type Line = { variantId: number; quantity: number };

/**
 * A plain buy link for these lines at this shop, or `undefined` when the shop
 * has no buy-link endpoint (use the `/cart` link) or there are no lines.
 * Carries no shopper details: those are added only as the checkout opens
 * (`withBuyDetails`), so a link that's kept or shared never holds them.
 */
export function buyPermalink(domain: string, lines: Line[], endpoints: Readonly<Record<string, string>> = BUY_ENDPOINTS): string | undefined {
  const endpoint = cleanEndpoint(endpoints[domain.toLowerCase()]);
  if (!endpoint || lines.length === 0) return undefined;
  const path = lines.map((l) => `${l.variantId}:${Math.max(1, Math.round(l.quantity))}`).join(',');
  const url = `${endpoint}/${path}`;
  return url.length <= MAX_BUY_LINK_BYTES ? url : undefined;
}

/** `/…/buy/123:1,456:2` — the lines part of a buy link, read back. */
export function isBuyLink(url: string): boolean {
  try {
    return /\/buy\/[0-9:,]+$/.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export type BuyDetails = {
  /** Which button it was, as on every other Shroo link: buy, cart, checkout… */
  campaign: string;
  /** The signed-in shopper's email, filled in at checkout. Never put in a link that's stored or shown. */
  email?: string | null;
  /**
   * Delivery details typed on Shroo's checkout page (`constants/buyerDetails.ts`),
   * filled in on the shop's checkout. Same rule as the email: only as the checkout opens.
   */
  buyer?: BuyerDetails | null;
};

/**
 * A buy link with Shroo's details on it: the attribution block (so the order
 * is recorded as coming from Shroo), UK delivery, and the shopper's email
 * when there is one. Keys keep their literal slashes, as Shopify's own
 * examples do; each key is set once, because Shopify drops every buyer and
 * cart detail if any key repeats. Any of these already on the link are
 * replaced, not doubled. A link that isn't a buy link comes back unchanged.
 */
export function withBuyDetails(url: string, details: BuyDetails): string {
  if (!isBuyLink(url)) return url;
  const u = new URL(url);
  const params: [string, string][] = [
    ['attribution/utm_source', 'shroo'],
    ['attribution/utm_medium', 'referral'],
    ['attribution/utm_campaign', details.campaign],
    ['attribution/referring_domain', REFERRING_DOMAIN],
    ['context/address_country', COUNTRY],
  ];
  const fromBuyer = details.buyer ? buyLinkFields(details.buyer) : [];
  params.push(...fromBuyer);
  const email = details.email?.trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !fromBuyer.some(([k]) => k === 'buyer/email')) {
    params.push(['buyer/email', email]);
  }

  const ours = new Set(params.map(([k]) => k));
  const kept = u.search
    .replace(/^\?/, '')
    .split('&')
    .filter((p) => {
      if (!p) return false;
      let key = p.split('=')[0];
      try {
        key = decodeURIComponent(key);
      } catch {
        /* keep as is */
      }
      return !ours.has(key);
    });
  const added = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  const full = `${u.origin}${u.pathname}?${[...kept, ...added].join('&')}${u.hash}`;
  // Over Shopify's size limit the shopper would land on the home page:
  // drop the delivery details first, then the email, then everything.
  if (full.length <= MAX_BUY_LINK_BYTES) return full;
  if (fromBuyer.length) return withBuyDetails(url, { campaign: details.campaign, email: email || details.buyer?.email });
  return email ? withBuyDetails(url, { campaign: details.campaign }) : url;
}
