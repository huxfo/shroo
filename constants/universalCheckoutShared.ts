import { Platform } from 'react-native';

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

/** Reads a shop's cart link (`https://<shop>/cart/<variant>:<qty>,...`) back into lines. */
export function linesFromCartLink(url: string): ShopLines | undefined {
  try {
    const u = new URL(url);
    const m = /^\/cart\/([0-9:,]+)$/.exec(u.pathname);
    if (!m) return undefined;
    const lines = m[1]
      .split(',')
      .map((part) => part.split(':').map(Number))
      .filter(([id, qty]) => Number.isSafeInteger(id) && id > 0)
      .map(([id, qty]) => ({ variantId: id, quantity: Number.isInteger(qty) && qty > 0 ? qty : 1 }));
    return lines.length ? { domain: u.hostname.toLowerCase(), lines } : undefined;
  } catch {
    return undefined;
  }
}

/** A one-window checkout for these shops, or null to use the per-shop flow. */
export async function prepareUniversalCheckout(shops: ShopLines[], platform: string = Platform.OS): Promise<string | null> {
  if (platform !== 'web' || shops.length < 2 || typeof fetch === 'undefined') return null;
  try {
    const res = await fetch('/api/checkout/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shops }),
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
