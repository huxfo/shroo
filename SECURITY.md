# Deployed site hardening

This is the web export (`vercel.json` / `netlify.toml`) specifically — a static
site with no backend. Every header below is enforced by whichever of those
two configs is actually deployed; keep them in sync if either changes.

**`public/_headers` carries the same Netlify headers a third way.** Checking
the live site found that none of these headers were actually present —
`netlify.toml`'s `[[headers]]` block only applies when Netlify builds from
the git repo itself; a deploy that only ever sees the published `dist/`
folder (a CLI deploy of just that directory, a drag-and-drop) never reads
`netlify.toml` at all, since it lives outside `dist/`. `public/_headers`
uses Netlify's own file-based header syntax instead, and — because Expo's
web export copies everything in `public/` into `dist/` verbatim on every
build — ships with the site regardless of how it's actually deployed. Keep
this file in sync with `netlify.toml`'s `[[headers]]` block too.

## Content-Security-Policy

Built by reading the real exported bundle and the real app code, not by
guessing a template — the exact process is worth repeating if a retailer is
added or removed:

- `connect-src` lists the 27 Shopify store domains in
  `constants/catalog/live/shopify.ts` (`products.json`, `products/<handle>.js`
  and `meta.json` — the discovery/confirmation reads this whole catalogue is
  built on) plus `https://open.er-api.com` (live GBP conversion,
  `constants/exchangeRates.ts`). Checkout itself (`cartLinkFor` →
  `Linking.openURL`) is a real browser navigation, not a `fetch`, so the
  individual stores' checkout/Shop Pay domains don't need to be here.
  `https://*.myshopify.com` is for "buy whole wardrobe": the shopper's browser
  makes each shop's cart on Shopify's cart endpoint (`<shop>.myshopify.com/api/ucp/mcp`,
  found via `/api/checkout/endpoints`), because Shopify throttles the same call
  from Shroo's server (`constants/universalCheckoutShared.ts`).
- `img-src` is `'self' data: https:` — any image over HTTPS. Product photos
  come from `cdn.shopify.com`, but the editorial stories
  (`constants/editorial/stories.json`, from `npm run fetch:stories`) use the
  cover images shops and Manchester culture titles attach to their posts,
  served from a changing set of hosts (shop domains, CloudFront, publishers'
  own CDNs). An allow-list there would silently break images whenever a
  source changes host. Images can't execute anything, so the trade-off is
  small; every *script* and *connection* source stays explicitly listed.
  `data:` because the bundle emits `data:image` URIs (placeholders/icons).
- `script-src` allows exactly one inline script, by hash, not
  `'unsafe-inline'`: `globalThis.__EXPO_ROUTER_HYDRATE__=true;`, the one
  static inline `<script>` Expo Router's web export always emits. **If an
  Expo/Expo Router upgrade ever changes that literal string, the build will
  render fine but that one line will be CSP-blocked** — recompute the hash
  (`crypto.createHash('sha256').update(script_text).digest('base64')`) and
  update both config files if that ever happens. No `'unsafe-eval'`: the
  bundle contains two `eval(` call sites (a server-only `crypto` fallback
  that never runs in a browser, and Metro's dynamic-`import()` chunk loader,
  which this app's web build never actually exercises — it ships one
  bundle). If this app ever adopts web code-splitting via dynamic `import()`,
  that changes and `'unsafe-eval'` would be needed.
- `style-src 'unsafe-inline'` is a real, accepted trade-off, not an oversight:
  React Native Web emits genuine inline `style="..."` attributes for
  dynamically-computed values (grid widths, animated opacity/transform —
  there is no way to pre-generate a CSS class for an arbitrary runtime
  number). Clerk's own CSP guidance independently requires the same thing for
  its CSS-in-JS.
- Clerk sources (`script-src`/`connect-src`'s `*.clerk.accounts.dev` +
  `*.protect.clerk.com`, `frame-src`; Clerk's `img.clerk.com` images are
  covered by `img-src`'s `https:`,
  `worker-src`) are present unconditionally, harmless whether or not
  `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is actually set (`app/_layout.tsx`'s
  `ClerkGate`) — straight from
  [Clerk's documented CSP guidance](https://clerk.com/docs/guides/secure/best-practices/csp-headers).
  `*.clerk.accounts.dev` only covers a *development* Clerk instance — a
  **production Clerk instance on a custom domain** (e.g. `clerk.shroo.uk`)
  needs that exact hostname added to `script-src` and `connect-src`
  explicitly; there's no way to predict it in advance, and this policy
  deliberately doesn't guess one.
- `wsrv.nl` (the image-proxy helper in `constants/imageProxy.ts`, for
  retailer CDNs that 403 non-browser user agents) would be allowed by
  `img-src`'s `https:`, but `proxied()` has no call site anywhere in the app
  right now — it's dead code.
- Verified against a real build, not just read: the actual production export
  (`npx expo export -p web`) was served locally with every header below
  attached and driven with a real headless Chromium across the home feed,
  search, and a real listing page (a genuine cross-origin fetch to a live
  retailer domain) — zero CSP violations, zero broken requests.

Full policy (both config files carry this verbatim):

```
default-src 'self';
script-src 'self' 'sha256-67fhrP0+BkBqmgGGXTtgiVO/9EQs3QruYNU/7fnRkI8=' https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://cdn.shopify.com https://img.clerk.com;
font-src 'self';
connect-src 'self' https://open.er-api.com https://au.tigermist.com https://edikted.com https://femmeluxe.co.uk https://lounge.com https://mackweldon.com https://missyempire.com https://peppermayo.com https://punkrockshop.co.uk https://rebelliousfashion.com https://rollersnakes.co.uk https://saboskirt.com https://us.princesspolly.com https://whitefoxboutique.com https://www.beginningboutique.com.au https://www.disturbia.co.uk https://www.dollskill.com https://www.jigsaw-online.com https://www.katesclothing.co.uk https://www.killstar.com https://www.motelrocks.com https://www.ohpolly.com https://www.percivalclo.com https://www.publicdesire.com https://www.sixthjune.com https://www.taylorstitch.com https://www.trueclassictees.com https://*.clerk.accounts.dev https://*.protect.clerk.com:*;
frame-src https://challenges.cloudflare.com https://*.protect.clerk.com;
worker-src 'self' blob:;
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'none';
upgrade-insecure-requests
```

## The other headers

| Header | Value | Why |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | Stops a browser guessing a response's type against what the server declared. |
| `X-Frame-Options` | `DENY` | Belt-and-braces alongside `frame-ancestors 'none'` for browsers that only honour the older header. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | This app links out to ~27 retailers constantly (`Linking.openURL`) — caps what they see in their own referrer logs to the origin, not the full path/query. |
| `Permissions-Policy` | camera/microphone/geolocation/payment/usb all `()`, plus `interest-cohort=()` | None of these are used anywhere in the app; `interest-cohort=()` opts out of FLoC/Topics. |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | Some isolation, without severing `window.opener` for a Clerk OAuth popup or a `Linking.openURL` checkout tab — `same-origin` (the stricter value) would risk breaking both. |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Both Vercel and Netlify already serve HTTPS-only; this pins it in the browser too. |

## What was actually verified before any of this shipped

`https://shroo.uk/` and `https://www.shroo.uk/` currently return a **Wix 404**
(`x-wix-request-id`, `server: Pepyaka`) — the domain is not presently pointed
at either deployment config in this repo. The headers above are real and
tested against the real production export, but there is nothing live at the
intended domain to confirm them against in production yet; re-run the same
check (`curl -sI https://shroo.uk/`) once the domain is actually pointed at
Vercel/Netlify, and confirm the headers come back as expected.

## Monitoring

**Uptime** — no code, no account needed from this repo: point any external
monitor (UptimeRobot, Better Uptime, Checkly — all have a free tier) at
`https://shroo.uk/health.txt`. It's a static file (`public/health.txt`) that
always returns the literal text `ok`; no app code runs, no cookies, nothing
personal is in the request or response. Also monitor `https://shroo.uk/`
itself if you want a check that the real homepage — not just a static file —
is being served.

**Errors** — `constants/errorWebhookSink.ts`, wired into `app/_layout.tsx`.
Does nothing until `EXPO_PUBLIC_ERROR_WEBHOOK_URL` is set (`.env.example`),
same "works with zero required secrets" rule as Clerk. Point it at any HTTPS
endpoint that accepts a JSON POST — a logging service's ingest URL, a small
serverless function — not a specific vendor SDK.

What it sends, and why it can't include fit-profile or wardrobe data: every
`reportError` call site in this codebase was read before this shipped (see
the review that added this file) — all of them pass a fixed `scope` tag plus
a `detail` object of ids/counts/flags, per `ErrorContext`'s own "never user
content" contract in `constants/errorReporting.ts`. The one violation found
during that review — the discover feed's catch block logging the user's
actual typed search `query` — was fixed to log `queryLength` instead
(`app/(tabs)/index.tsx`). The webhook payload is exactly `{ name, message,
scope, detail, platform, at }` and nothing else: no stack trace, no cookies,
no user id or email, no session replay (there is none of that machinery
here). The receiving server will still see the caller's IP at the network
level — true of any HTTP request to any host, and not something this file
adds to.
