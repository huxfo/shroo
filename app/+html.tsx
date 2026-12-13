import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

import { SEARCH_DESCRIPTION, SHARE_LINE } from '@/constants/positioning';

/**
 * Web-only root HTML, wrapping every statically-exported page
 * (`npx expo export --platform web`, per `app.json`'s `web.output: "static"`).
 * Runs in Node at build time — no DOM/browser APIs here — so this is a single
 * static `<head>` shared by every route, not per-page metadata.
 *
 * `expo-router/head`'s `<Head>` looks like the obvious way to do per-page
 * titles instead, but it's client-side only — verified by rendering one from
 * the root layout and checking the static export: the text reaches the JS
 * bundle but never the pre-rendered HTML, because `<Head>` gates on
 * `useIsFocused()`, which is never true during a one-shot static render (there
 * is no live navigator). It only takes effect after hydration, in a browser
 * that already ran the JS — exactly the audience that doesn't need it, since
 * they'd see the real page regardless. A crawler or link-preview bot that
 * doesn't execute JS — which is most of them — needs the title to already be
 * correct in the HTML source, which only this file can guarantee.
 *
 * One quirk that follows from this: Expo Router's own static template always
 * emits an empty `<title data-rh="true"></title>` ahead of whatever's written
 * here — a reserved slot for `<Head>` to take over client-side, present
 * whether or not anything ever uses `<Head>`. It isn't something this file
 * controls. Real browsers and JS-executing crawlers (Google, Bing) resolve
 * `document.title` to the *last* `<title>` parsed, so the title below —
 * placed after it — is what a person or a modern crawler actually sees; it's
 * only a simpler, non-JS unfurler reading raw source top-to-bottom that could
 * end up with the empty one. Worth knowing if a particular share target's
 * preview ever shows a blank title.
 *
 * `SITE_URL` assumes the production domain (shroo.uk). Metadata that depends
 * on it (canonical, OG/Twitter image/URL) only makes sense once the site is
 * actually live there — this isn't meant to flex per-environment for local
 * dev or a preview deploy on a different host.
 */

const SITE_URL = 'https://shroo.uk';
// "Browse", not "shop" — the word "shop" as a verb reads as "buy", and there
// is no unified buying across shops here; see `constants/webGate.ts` and
// `components/web/LandingPage.tsx`'s own explain copy. Matches what a
// visitor actually finds at "/" while the pre-launch gate is active (the
// landing pitch, not the discover feed) — built from the live store count
// (`SHOPIFY_STORES.length`) rather than naming specific retailers, which
// only this file can keep accurate until a route-aware alternative exists —
// a hand-typed list of names goes stale the moment a retailer is added or
// removed (it already had, naming five retailers against twenty-seven real
// ones). This is also the only base copy a non-JS crawler sees for every
// route *except* the five public ones `scripts/injectRouteMetadata.js`
// overwrites after export — see that file for the per-route versions and
// why this one file can't do per-route metadata on its own.
const TITLE = 'shroo';
const ICON_VERSION = '8';
const DESCRIPTION = SHARE_LINE;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />

        <title>{TITLE}</title>
        <meta name="description" content={SEARCH_DESCRIPTION} />
        <link rel="canonical" href={SITE_URL} />
        <meta name="theme-color" content="#C8242B" />
        {/*
          Tab icons — the bold "S" mark (`assets/images/favicon.png`), never
          the six-letter wordmark, which is illegible at 16–32px. Expo's own
          build used to inject an unversioned `<link rel="icon" href="/favicon.ico">`
          from `app.json`'s `web.favicon`; Safari cached that one for good, so
          `web.favicon` is gone and `public/favicon.ico` is linked here with
          `?v=` like the rest. The explicit PNG sizes cover Chrome,
          Firefox and Edge; Safari (tabs, tab groups, Favorites) uses the
          apple-touch-icon and otherwise draws a plain letter tile. The
          manifest gives Chrome/Android their home-screen sizes. All of
          these come from `scripts/generateBrandAssets.py`.

          Every icon here is cream S on red (Google results, link previews,
          home screens). The browser tab alone gets red S on cream: once the
          app runs, app/_layout.tsx points these links at `tab-icon-*`,
          because Safari in dark mode adds a white plate behind a red-square
          tab icon. Safari tabs use the largest rel="icon", so all of them
          are swapped.

          `?v=` busts browser favicon caches (Safari's especially sticky one)
          — bump ICON_VERSION whenever the icon artwork changes.
        */}
        <link rel="icon" type="image/png" sizes="16x16" href={`/favicon-16x16.png?v=${ICON_VERSION}`} />
        <link rel="icon" type="image/png" sizes="32x32" href={`/favicon-32x32.png?v=${ICON_VERSION}`} />
        <link rel="icon" type="image/png" sizes="48x48" href={`/favicon-48x48.png?v=${ICON_VERSION}`} />
        <link rel="icon" type="image/png" sizes="96x96" href={`/favicon-96x96.png?v=${ICON_VERSION}`} />
        <link rel="icon" type="image/png" sizes="192x192" href={`/icon-192.png?v=${ICON_VERSION}`} />
        <link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href={`/favicon.ico?v=${ICON_VERSION}`} />
        <link rel="apple-touch-icon" sizes="180x180" href={`/apple-touch-icon.png?v=${ICON_VERSION}`} />
        <link rel="manifest" href={`/manifest.webmanifest?v=${ICON_VERSION}`} />

        {/* Open Graph — link previews on iMessage, Slack, WhatsApp, Facebook, etc. */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Shroo" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={SITE_URL} />
        <meta property="og:image" content={`${SITE_URL}/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />

        {/* Twitter/X card — falls back to the Open Graph tags above for everything but `card`. */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.png`} />

        {/*
          Disable body scrolling on web. This makes ScrollView components work closer to how they do on native.
          However, body scrolling is often nice to have for mobile web. If you want to enable it, remove this line.
        */}
        <ScrollViewStyleReset />

        {/* Using raw CSS styles as an escape-hatch to ensure the background color never flickers in dark-mode. */}
        <style dangerouslySetInnerHTML={{ __html: responsiveBackground }} />
        {/* The logo is live text set in Noot, so its face is fetched with the
            page rather than discovered late in the stylesheet. */}
        <link rel="preload" href="/fonts/Noot-Regular.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <style dangerouslySetInnerHTML={{ __html: futuraFaces }} />
        <style dangerouslySetInnerHTML={{ __html: motionAndFocus }} />
        {/* Add any additional <head> elements that you want globally available on web... */}
      </head>
      <body>{children}</body>
    </html>
  );
}

/**
 * The website's text faces — see `Fonts` in `constants/theme.ts`. Each family
 * tries the visitor's own Futura first (built into every Mac, iPhone and
 * iPad, matched by PostScript or full name) and only downloads Jost, the free
 * Futura-style fallback in `public/fonts/`, when it isn't installed. Futura
 * itself is never served. `swap` shows text straight away in a fallback face
 * rather than holding it invisible while Jost loads.
 */
const futuraFace = (family: string, local: string[], jost: string) =>
  `@font-face{font-family:'${family}';src:${local.map((n) => `local('${n}')`).join(',')},url('/fonts/${jost}') format('truetype');font-display:swap;}`;
const futuraFaces = [
  futuraFace('ShrooFutura-Medium', ['Futura-Medium', 'Futura Medium'], 'Jost-Medium.ttf'),
  futuraFace('ShrooFutura-Semi', ['Futura-Bold', 'Futura Bold'], 'Jost-SemiBold.ttf'),
  futuraFace('ShrooFutura-Bold', ['Futura-Bold', 'Futura Bold'], 'Jost-Bold.ttf'),
  // Noot, the face the logo is set in (`Fonts.logo`). `block`, not `swap`:
  // the wordmark is the brand, so it waits a moment for its own face rather
  // than flashing up in another.
  `@font-face{font-family:'Noot';src:url('/fonts/Noot-Regular.ttf') format('truetype');font-display:block;}`,
].join('');

/**
 * Site-wide rules for the moving parts (`constants/motion.ts`,
 * `components/motion/*`) and for keyboard focus:
 *   - "reduce motion" switches every CSS transition and animation off in one
 *     place, so no component can forget to;
 *   - keyboard focus gets a Shroo-red ring in place of the browser's blue
 *     (mouse clicks show none — `:focus-visible`);
 *   - selected text is red on off-white, and the scrollbars of the sideways
 *     rails (category chips, "you may also like") are hidden — they scroll by
 *     swipe, trackpad or their arrow buttons.
 */
const motionAndFocus = `
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
:focus-visible {
  outline: 2px solid #C8242B;
  outline-offset: 2px;
}
input:focus-visible, textarea:focus-visible {
  outline: none;
}
::selection {
  background: #C8242B;
  color: #FBF3E7;
}
[data-rail]::-webkit-scrollbar {
  display: none;
}`;

const responsiveBackground = `
body {
  background-color: #F4F1EC;
}
@media (prefers-color-scheme: dark) {
  body {
    background-color: #1E1B18;
  }
}`;
