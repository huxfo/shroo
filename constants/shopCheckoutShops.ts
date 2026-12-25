import { Platform } from 'react-native';

import { withShrooTag } from '@/constants/affiliate';
import { cartLinkFields, validEmail, type BuyerDetails } from '@/constants/buyerDetails';
import { isBuyLink, withBuyDetails } from '@/constants/catalog/live/buyLinks';
import { ALL_SHOPIFY_STORES } from '@/constants/catalog/live/stores';

/**
 * Buying through Shroo: for the shops listed here, "buy" opens the shop's own
 * Shopify checkout over Shroo (Shopify's Checkout Kit, a popup window with
 * Shroo dimmed behind it) instead of sending the shopper off to the shop's
 * site in a new tab. The card payment goes straight to the shop through
 * Shopify and the order lands in the shop's own Shopify to post as normal:
 * Shroo never sees the money or the parcel. The checkout always shows the
 * shop's name, because the shop is the seller.
 *
 * On for every listed shop (they're all Shopify). To switch a shop off, add
 * its `retailerId` from `constants/catalog/live/stores.ts` to
 * `NOT_IN_SHROO_CHECKOUT`. A shop that has switched outside checkouts off,
 * or a browser that can't open one, falls back to the shop's site (see
 * `constants/shopCheckout.web.ts`).
 *
 * Website only: the phone app keeps opening the shop's site for now.
 */
export const NOT_IN_SHROO_CHECKOUT: readonly string[] = [];

const SHOP_IDS = new Set(ALL_SHOPIFY_STORES.map((s) => s.retailerId));

/** Whether "buy" for this shop opens its checkout over Shroo. */
export function checksOutInShroo(storeId: string | undefined, platform: string = Platform.OS): boolean {
  return platform === 'web' && !!storeId && SHOP_IDS.has(storeId) && !NOT_IN_SHROO_CHECKOUT.includes(storeId);
}

/**
 * The cart link as Shroo's checkout opens it, tagged so the order shows as
 * coming from Shroo in the shop's Shopify. Never wrapped in an affiliate
 * link, which would break the checkout window.
 *
 * A Shopify buy link (`constants/catalog/live/buyLinks.ts`) carries Shroo in
 * its attribution block, starts on UK delivery and, for a signed-in shopper,
 * has their email filled in. The email is added only here, as the checkout
 * opens, and never to a link that goes through an affiliate network.
 *
 * An older `/cart` link gets `attributes[source]=shroo` on the order itself
 * (under "additional details") and utm tags for the shop's analytics.
 */
export function shrooCheckoutUrl(
  cartUrl: string,
  buyer: { email?: string | null; details?: BuyerDetails | null } = {},
): string {
  if (isBuyLink(cartUrl)) return withBuyDetails(cartUrl, { campaign: 'checkout', email: buyer.email, buyer: buyer.details });
  const tagged = withShrooTag(cartUrl, 'checkout');
  try {
    const u = new URL(tagged);
    u.searchParams.set('attributes[source]', 'shroo');
    // An older cart link fills in the same details with Shopify's `checkout[...]` fields.
    const fields = buyer.details ? cartLinkFields(buyer.details) : [];
    if (!fields.length && buyer.email && validEmail(buyer.email)) fields.push(['checkout[email]', buyer.email.trim()]);
    for (const [k, v] of fields) u.searchParams.set(k, v);
    return u.toString();
  } catch {
    return tagged;
  }
}

export type ShopCheckoutOptions = {
  /** The shop's name, for messages. */
  brand: string;
  /** How many pieces and what they're worth, for the stats page. */
  items: number;
  valueMinor?: number;
  /** The signed-in shopper's email, filled in on the shop's checkout. */
  email?: string | null;
  /** Delivery details typed on Shroo's checkout page, filled in on the shop's checkout. */
  buyer?: BuyerDetails | null;
  /** 'buy' for one piece, 'cart' for a shop's share of a wardrobe. */
  kind: 'buy' | 'cart';
  /** Where to send the shopper if the checkout can't open over Shroo. */
  fallbackUrl: string;
  /** The order went through. */
  onComplete?: () => void;
  /** The checkout window closed, paid or not. */
  onClose?: (completed: boolean) => void;
};
