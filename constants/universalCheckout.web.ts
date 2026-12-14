import type { ShopifyUniversalCheckout } from '@shopify/checkout-kit';

import { track } from '@/constants/analytics';
import { reportError } from '@/constants/errorReporting';
import { shrooOverlay } from '@/constants/shopCheckout.web';
import type { UniversalOptions } from '@/constants/universalCheckoutShared';

export { linesFromCartLink, prepareUniversalCheckout } from '@/constants/universalCheckoutShared';

let registered = false;
function register(): boolean {
  if (registered) return true;
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return false;
  try {
    // Loaded on first use: the site is pre-rendered where browser globals don't exist.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@shopify/checkout-kit/shopify-universal-checkout');
    registered = !!customElements.get('shopify-universal-checkout');
  } catch (e) {
    reportError(e, { scope: 'shop-checkout' });
  }
  return registered;
}

/**
 * Opens one checkout window for every shop (Shopify Universal Checkout).
 * Must be called straight from a tap. The shopper signs in to Shop Pay once
 * and pays once; Shopify passes each shop its own order.
 */
export function openUniversalCheckout(continueUrl: string, opts: UniversalOptions): void {
  if (!register()) {
    opts.onUnavailable?.();
    return;
  }
  const el = document.createElement('shopify-universal-checkout') as ShopifyUniversalCheckout;
  el.src = continueUrl;
  el.target = 'popup';
  el.setAttribute('log-level', 'error');
  el.setAttribute('telemetry', 'false');
  el.style.display = 'none';
  el.style.setProperty('--shopify-checkout-dialog-width', '480');
  el.style.setProperty('--shopify-checkout-dialog-height', '780');

  const overlay = shrooOverlay(`${opts.shopCount} shops`, el, {
    title: `one checkout, ${opts.shopCount} shops`,
    line: 'finish in the checkout window. each shop gets its own order and payment.',
  });

  const completed = new Set<string>();
  let anything = false;
  const listeners = new AbortController();
  const { signal } = listeners;

  const onEntries = (entries: readonly { context?: { shopId?: string; status?: string }; checkout?: { status?: string } }[]) => {
    anything = true;
    for (const { context, checkout } of entries) {
      const status = !context?.status || context.status === 'active' ? checkout?.status : context.status;
      const shop = context?.shopId;
      if (shop && status === 'completed' && !completed.has(shop)) {
        completed.add(shop);
        track('order', { items: 0 });
        opts.onShopComplete?.();
      }
    }
  };
  el.addEventListener('start', (e) => onEntries(e.detail), { signal });
  el.addEventListener('update', (e) => onEntries(e.detail), { signal });
  el.addEventListener('complete', (e) => onEntries(e.detail), { signal });
  el.addEventListener('blocked', () => overlay.showBlocked(), { signal });
  el.addEventListener(
    'error',
    (e) => {
      anything = true;
      for (const entry of e.detail) {
        reportError(new Error(`universal checkout: ${entry.error?.code ?? 'unknown'}`), { scope: 'shop-checkout', detail: { code: entry.error?.code } });
      }
    },
    { signal },
  );
  el.addEventListener(
    'close',
    () => {
      listeners.abort();
      overlay.remove();
      el.remove();
      // A close with nothing before it means Shop Pay sign-in was dismissed:
      // nothing was shown or bought, and the shopper can simply open it again.
      opts.onClose?.(anything ? completed.size : 0);
    },
    { signal },
  );

  document.body.append(el);
  track('cart', { items: opts.items, valueMinor: opts.valueMinor });
  el.open();
  overlay.show();
}
