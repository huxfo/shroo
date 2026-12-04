# Shroo backend brief (for Replit)

> **Status: section 1 built (needs your Supabase `DATABASE_URL` to run); sections 2–4 not built.**
> The catalogue service and `/health` are in `server/` — see `server/README.md`.
> The app runs fully without the server, and each unbuilt feature is off or
> clearly marked as unavailable:
>
> | Feature | What the app does today |
> |---|---|
> | 1. Catalogue service | **Built.** With `EXPO_PUBLIC_API_URL` set, the website loads the server's refreshed product list; otherwise (or if the server is down) the bundled `public/curated-products.json`. Live price/stock on product pages still comes from each shop |
> | 2. Account sync | Local-only (`constants/sync/localProvider.ts`). Sign-in, sign-up, account and privacy screens all say data stays on this device and nothing syncs |
> | 3. Email sign-up | No form is shown unless `EXPO_PUBLIC_SIGNUP_ENDPOINT` is set (`constants/signup.ts`). Don't set it until an endpoint really stores addresses and you've tested a sign-up |
> | 4. Error-report relay | Errors go to the console only, unless `EXPO_PUBLIC_ERROR_WEBHOOK_URL` is set. Don't put a secret webhook URL there — it ships in the public bundle |
> | 5. Health check | `GET /health` on the server returns `ok`. `/health.txt` on the website is still just a static file showing the site is served |

Shroo is an Expo / React Native app (iOS, Android and web) for discovering and comparing
fashion across many UK shops. Right now it has **no backend**: everything runs on the
device or in the visitor's browser. This brief is the job for Replit: build the backend
the app is already designed to plug into, without redesigning the app.

Read `AGENTS.md`, `constants/catalog/README.md` and `constants/sync/README.md` first.
Expo is on SDK 57; read the versioned docs before touching app code.

## Ground rules

1. **Put all backend code in a new top-level `server/` folder** (Node + TypeScript).
   Only touch app code where a step below says so.
2. **Don't change the app's screens, design or behaviour.** The app switches to the
   backend through two existing boundaries: `setCatalog()` in
   `constants/catalog/index.ts` and the provider interface in `constants/sync/`.
3. **No secrets in the app.** Anything named `EXPO_PUBLIC_*` ships in the public
   bundle. Database keys, Clerk secret keys and webhook URLs with tokens live only in
   the server, in Replit Secrets.
4. **Everything still works without the backend.** If an env var isn't set or the
   server is down, the app falls back to what it does today (local-only, live fetch).
5. **Keep the checks green:** `npm run typecheck`, `npm run lint`, `npm test`.
   Add tests for new server code.
6. CORS: allow `https://shroo.uk`, `https://www.shroo.uk` and `http://localhost:8081`.

## What to build, in priority order

### 1. Catalogue service (most important)
Today the product index is frozen at a one-off capture (`scripts/captureShops.mjs`),
and prices and stock are fetched live from each shop in the visitor's browser
(`constants/catalog/live/`). The shops rate-limit full catalogue requests
(products.json returns 429 with a 60-second retry-after).

- A **scheduled job** (every few hours) that refreshes the product list slowly,
  respecting retry-after, and stores products, prices, sizes, stock and
  `lastCheckedAt` in Postgres (Supabase or Replit's Postgres).
- A read-only **API** the app calls instead of the frozen capture, e.g.
  `GET /catalog/products?query=&category=&retailer=&page=` and `GET /catalog/products/:id`.
- A new `CatalogProvider` in the app that reads from that API, switched on with
  `setCatalog()` when `EXPO_PUBLIC_API_URL` is set.
- **Design the ingest so the data source can be swapped.** The plan is to move to
  licensed affiliate product feeds (Rakuten Advertising) for a public launch. Keep the
  shop-specific fetching behind one "source" interface so a feed importer can replace it.
- Keep the app's honesty rules: unknown stock stays "unknown", never invented
  (see the `Availability` type).

### 2. Account sync
Saved items, wardrobe and fit profile are stored only on the device. Sign-in uses Clerk
(`@clerk/expo`). The data model in `constants/sync/` is already designed to merge with a
server copy (records carry rev, updatedAt, deviceId and deletedAt tombstones).

- Endpoints to push and pull a user's synced collections.
- **Verify the Clerk session token on every request** and only ever return the signed-in
  user's own data.
- A server sync provider in the app that implements the existing interface in
  `constants/sync/`, used only when signed in and `EXPO_PUBLIC_API_URL` is set.
- Account deletion removes the user's server data too.

### 3. Email sign-up endpoint
`components/web/LandingPage.tsx` POSTs `{ "email": "..." }` to `EXPO_PUBLIC_SIGNUP_ENDPOINT`.
Build `POST /signup` that validates, de-duplicates, stores the address with a timestamp,
and is rate-limited. Add an unsubscribe route.

### 4. Error-report relay
`constants/errorWebhookSink.ts` can POST a small, non-sensitive error payload to
`EXPO_PUBLIC_ERROR_WEBHOOK_URL`. Build a rate-limited `POST /errors` receiver so no
secret webhook URL ever sits in the app. Store or forward reports server-side.

### 5. Health check
`GET /health` returns `ok`.

## When you finish
- List every new environment variable (server secrets vs `EXPO_PUBLIC_*`) in
  `.env.example` and in `server/README.md`, with how to run the server and the job.
- Summarise exactly which existing app files you changed and why.
- Don't remove the website gate in `constants/webGate.ts` or any existing tests.
