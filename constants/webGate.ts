import { Platform } from 'react-native';

/**
 * Pre-launch gate for the *website* only — native is never affected by this
 * file. While active, shroo.uk shows only the landing pitch, privacy and
 * contact; every other route (discover, search, wardrobe, checkout,
 * sign-in, sign-up, reset-password, account, listing...) redirects back to
 * "/" (`app/_layout.tsx`), and "/" itself renders the landing pitch instead
 * of the real discover feed (`app/(tabs)/index.tsx`, `app/(tabs)/_layout.tsx`).
 *
 * **Off** right now — shroo.uk shows the real app (discover, search,
 * listings, tab bar). `LandingPage.tsx` is kept, unreferenced except by this
 * flag, specifically so flipping this back to `true` restores the gate with
 * no other changes. `isSignInDisabled`/`isCheckoutDisabled` below are
 * deliberately independent of this: the website is still a preview (no
 * purchases, no accounts) even with the full feed visible, and flipping this
 * gate back on later shouldn't be what re-enables those — they're separate
 * decisions with their own switches.
 */
export function isWebGateActive(platform: string = Platform.OS): boolean {
  return false;
}

/**
 * Whether sign-in is switched off. On everywhere since Dec 2026 (profiles keep
 * wardrobes across devices); a build with no Clerk key still shows
 * "unavailable" on its own. Flip back to `platform === 'web'` to hide it on
 * the website. See `app/sign-in.tsx`.
 */
export function isSignInDisabled(_platform: string = Platform.OS): boolean {
  return false;
}

/**
 * Whether the wardrobe's per-shop "buy all" buttons are switched off. They
 * only open each shop's own cart with the items already in it (a Shopify cart
 * link), so Shroo never takes payment: on since Dec 2026 everywhere,
 * including the website. Flip back to `platform === 'web'` to hide them on
 * the website again. See `app/checkout.tsx`.
 */
export function isCheckoutDisabled(_platform: string = Platform.OS): boolean {
  return false;
}

export const WEB_GATE_ALLOWED_PATHS = ['/', '/privacy', '/contact'];

/**
 * `usePathname()` reflects whatever path the browser bar actually shows —
 * which is the clean path on a real visit (Vercel's `cleanUrls`/Netlify's
 * default pretty-URL serving rewrite `.html` away before the page ever
 * loads), but a request for the literal `/privacy.html` file is still a
 * valid, fetchable URL on both hosts, and resolves to the un-rewritten path
 * instead. Normalising both to the same shape here means a direct `.html`
 * link behaves the same as the clean one, rather than looking like a gated
 * route and bouncing someone who should be let through.
 */
function normalizePath(pathname: string): string {
  const stripped = pathname.replace(/(^|\/)index\.html$/i, '$1').replace(/\.html$/i, '');
  if (stripped === '') return '/';
  return stripped.length > 1 && stripped.endsWith('/') ? stripped.slice(0, -1) : stripped;
}

export function isWebGateAllowedPath(pathname: string): boolean {
  return WEB_GATE_ALLOWED_PATHS.includes(normalizePath(pathname));
}
