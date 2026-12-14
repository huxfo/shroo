import type { ShopifyCheckout } from '@shopify/checkout-kit';

import { track } from '@/constants/analytics';
import { reportError } from '@/constants/errorReporting';
import { openExternal } from '@/constants/links';
import { tell } from '@/constants/notice';
import { shrooCheckoutUrl, type ShopCheckoutOptions } from '@/constants/shopCheckoutShops';

/**
 * Opens a shop's own Shopify checkout over Shroo, using Shopify's Checkout Kit
 * (`<shopify-checkout>`, https://shopify.dev/docs/agents/carts-and-checkout/checkout-kit).
 * Checkout opens in a popup window on the shop's checkout, with a dimmed
 * overlay over Shroo while it's open; the shopper pays the shop there and the
 * order goes into the shop's own Shopify. Nothing here sees the payment.
 *
 * Must be called straight from a tap, or the browser blocks the popup.
 *
 * If the checkout can't open over Shroo (an old browser, the shop has switched
 * outside checkouts off, Checkout Kit didn't load), the shopper is sent to the
 * shop's own site instead, as every other shop works.
 */

let registered = false;
function register(): boolean {
  if (registered) return true;
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return false;
  try {
    // Loaded on first use, not at import: the site is pre-rendered on a
    // server, where the browser-only globals this touches don't exist.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@shopify/checkout-kit/shopify-checkout');
    registered = !!customElements.get('shopify-checkout');
  } catch (e) {
    reportError(e, { scope: 'shop-checkout' });
  }
  return registered;
}

let current: ShopifyCheckout | null = null;

export function openShopCheckout(cartUrl: string, opts: ShopCheckoutOptions): void {
  const details = { shop: opts.brand, items: opts.items, valueMinor: opts.valueMinor };
  const fallback = () => {
    void openExternal(opts.fallbackUrl, { label: opts.brand, track: { kind: opts.kind, ...details } });
  };

  if (!register()) return fallback();

  // One checkout at a time.
  current?.close();
  current?.remove();

  const el = document.createElement('shopify-checkout') as ShopifyCheckout;
  el.src = shrooCheckoutUrl(cartUrl);
  el.target = 'popup';
  el.setAttribute('log-level', 'error');
  // No usage data sent to Shopify from Shroo's pages.
  el.setAttribute('telemetry', 'false');
  current = el;

  let started = false;
  let completed = false;
  const listeners = new AbortController();
  const { signal } = listeners;

  el.addEventListener('start', () => (started = true), { signal });
  el.addEventListener(
    'complete',
    () => {
      completed = true;
      track('order', details);
      opts.onComplete?.();
    },
    { signal },
  );
  el.addEventListener(
    'error',
    (event) => {
      const code = event.detail?.error?.code;
      reportError(new Error(`shop checkout: ${code ?? 'unknown'}`), { scope: 'shop-checkout', detail: { shop: opts.brand, code } });
      // Before it got going: this shop or browser can't do it here, so go to the shop's site.
      if (!started && !completed) {
        el.close();
        fallback();
      } else if (!completed) {
        tell('checkout stopped', `${opts.brand}’s checkout hit a problem. nothing was charged unless you saw an order number. try again, or buy on ${opts.brand}’s own site.`);
      }
    },
    { signal },
  );
  el.addEventListener(
    'close',
    () => {
      listeners.abort();
      el.remove();
      if (current === el) current = null;
      opts.onClose?.(completed);
    },
    { signal },
  );

  document.body.append(el);
  track(opts.kind, details);
  el.open();
}
