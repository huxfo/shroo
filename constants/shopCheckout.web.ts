import type { ShopifyCheckout } from '@shopify/checkout-kit';

import { track } from '@/constants/analytics';
import { reportError } from '@/constants/errorReporting';
import { openExternal } from '@/constants/links';
import { tell } from '@/constants/notice';
import { Brand, Fonts, TextSize } from '@/constants/theme';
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
export function register(): boolean {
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

/**
 * Shroo's own screen behind the checkout window, in place of Shopify's
 * default one (hidden below). Says which shop is being paid, brings the
 * window back if it gets lost behind Shroo, and offers to try again if the
 * browser blocked it.
 */
type Closable = { open(): void; close(): void; focus(): void };

export function shrooOverlay(
  brand: string,
  el: Closable,
  words: { title: string; line: string } = { title: `paying ${brand}`, line: 'finish in the checkout window, you pay them directly.' },
) {
  const root = document.createElement('div');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', words.title);
  Object.assign(root.style, {
    position: 'fixed', inset: '0', zIndex: '2147483000', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '24px', background: 'rgba(20, 18, 16, 0.55)', backdropFilter: 'blur(3px)', webkitBackdropFilter: 'blur(3px)',
  } as Partial<CSSStyleDeclaration>);

  const card = document.createElement('div');
  Object.assign(card.style, {
    background: Brand.offWhite, color: Brand.ink, borderRadius: '22px', padding: '30px 28px 22px', maxWidth: '380px', width: '100%',
    textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.25)', fontFamily: Fonts.sans,
  } as Partial<CSSStyleDeclaration>);

  const title = document.createElement('div');
  Object.assign(title.style, { fontFamily: Fonts.display, fontSize: `${TextSize.medium}px`, lineHeight: '32px', color: Brand.red, marginBottom: '8px' });
  const line = document.createElement('div');
  Object.assign(line.style, { fontSize: `${TextSize.small}px`, lineHeight: '21px', opacity: '0.8', marginBottom: '22px' });

  const primary = document.createElement('button');
  Object.assign(primary.style, {
    display: 'block', width: '100%', border: '0', borderRadius: '999px', padding: '15px 20px', background: Brand.red, color: Brand.offWhite,
    fontFamily: Fonts.display, fontSize: `${TextSize.small}px`, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer',
  } as Partial<CSSStyleDeclaration>);
  const cancel = document.createElement('button');
  cancel.textContent = 'cancel';
  Object.assign(cancel.style, {
    display: 'block', margin: '12px auto 0', border: '0', background: 'none', color: Brand.ink, opacity: '0.6',
    fontFamily: Fonts.sans, fontSize: `${TextSize.small}px`, textDecoration: 'underline', cursor: 'pointer', padding: '6px 10px',
  } as Partial<CSSStyleDeclaration>);
  cancel.onclick = () => el.close();

  let blocked = false;
  const showOpen = () => {
    blocked = false;
    title.textContent = words.title;
    line.textContent = words.line;
    primary.textContent = 'show checkout';
  };
  const showBlocked = () => {
    blocked = true;
    title.textContent = 'one more tap';
    line.textContent = 'your browser stopped the checkout window opening.';
    primary.textContent = 'open checkout';
  };
  // Must be the tap itself that reopens it, or the browser blocks it again.
  primary.onclick = () => {
    if (blocked) {
      showOpen();
      el.open();
    } else el.focus();
  };
  root.onkeydown = (e) => {
    if (e.key === 'Escape') el.close();
  };

  showOpen();
  card.append(title, line, primary, cancel);
  root.append(card);
  return { root, showBlocked, show: () => { document.body.append(root); primary.focus(); }, remove: () => root.remove() };
}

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
  el.src = shrooCheckoutUrl(cartUrl, { email: opts.email, details: opts.buyer });
  el.target = 'popup';
  el.setAttribute('log-level', 'error');
  // No usage data sent to Shopify from Shroo's pages.
  el.setAttribute('telemetry', 'false');
  // Shopify's own grey screen behind the window is replaced by Shroo's.
  el.style.display = 'none';
  // A small window over Shroo, about the size of a phone screen, centred.
  // (Phones can't open a small window: there it opens as its own tab.)
  el.style.setProperty('--shopify-checkout-dialog-width', '460');
  el.style.setProperty('--shopify-checkout-dialog-height', '760');
  const overlay = shrooOverlay(opts.brand, el);
  current = el;

  let started = false;
  let completed = false;
  const listeners = new AbortController();
  const { signal } = listeners;

  el.addEventListener('start', () => (started = true), { signal });
  el.addEventListener('blocked', () => overlay.showBlocked(), { signal });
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
        overlay.remove();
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
      overlay.remove();
      el.remove();
      if (current === el) current = null;
      opts.onClose?.(completed);
    },
    { signal },
  );

  document.body.append(el);
  track(opts.kind, details);
  el.open();
  overlay.show();
}
