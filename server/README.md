# Shroo server

Node + TypeScript, in its own folder with its own `package.json`. Section 1 of
`BACKEND_BRIEF.md` (the catalogue service) is built; sections 2–5 are not yet
(`/health` is included because it's one line).

## What it does

- **Catalogue refresh job** — reads every shop in `constants/catalog/live/stores.ts`
  (the same list the app uses) from its public Shopify `products.json`, slowly:
  one shop at a time, a pause between pages (`INGEST_PAGE_DELAY_MS`), and on a
  `429` it waits as long as the shop asks (up to 5 minutes) before retrying.
  Saves products, prices, sizes, stock and `last_checked_at` to Postgres.
  Products a *complete* refresh no longer finds are marked delisted; a throttled
  or failed refresh never removes anything. Runs every `INGEST_INTERVAL_HOURS`
  while the server is up, or on demand with `npm run ingest`. Every run is
  recorded in the `ingest_runs` table.
- **Read-only API**
  | Route | Returns |
  |---|---|
  | `GET /health` | `ok` |
  | `GET /catalog/products?query=&category=&retailer=&gender=&page=&limit=` | `{ products, page, limit, total }` — full-text search; `category` is one of the app's buckets (`top`, `jeans`, `skirt`, `jacket`, `knit`, `shoes`, `bag`, `piece`); `limit` ≤ 100 |
  | `GET /catalog/products/:id` | one product (`id` like `www.ohpolly.com:1234567`) |
  | `GET /catalog/capture` | every listed product in the app's product-list shape — what the website loads at start-up |
  CORS allows `https://shroo.uk`, `https://www.shroo.uk`, `http://localhost:8081`
  (+ `CORS_EXTRA_ORIGINS`). 120 requests a minute per visitor. Big responses are gzipped.
- **Same rules as the app.** Stock the shop didn't state stays `null` (unknown),
  never guessed. Products the app never shows — occult imagery, homeware, toys,
  kids' sizes (`isClothingOrShoes` in `constants/catalog/categories.ts`) — are
  stored but never served.
- **Swappable source.** Shop fetching sits behind `CatalogSource`
  (`src/catalog/types.ts`); `src/catalog/sources/shopify.ts` is the only
  implementation. A licensed feed importer (Rakuten Advertising) can replace it
  without touching the database, the job or the API.

## Keys and where they go

| Variable | Where | Secret? | Needed for |
|---|---|---|---|
| `DATABASE_URL` | `server/.env` | **Yes** | Section 1 (now) |
| `EXPO_PUBLIC_API_URL` | root `.env` (the app) | No — it's just the server's address | Section 1 (now) |
| `CLERK_SECRET_KEY` | `server/.env` | **Yes** | Section 2 (later) |
| `BREVO_API_KEY` | `server/.env` | **Yes** | Section 3 (later) |
| `BREVO_LIST_ID` | `server/.env` | No, but server-only | Section 3 (later) |

`server/.env` is git-ignored and read only by the server. **Never put a secret
in an `EXPO_PUBLIC_` variable** — those are baked into the public app bundle.
All variables, with where to find each one, are in `server/.env.example`.

## Running it on your Mac

```sh
cd server
npm install
cp .env.example .env        # then paste DATABASE_URL into .env
npm run migrate             # creates the tables in Supabase (safe to re-run)
npm run ingest              # first full refresh — slow on purpose (~30–60 min)
npm start                   # API on http://localhost:8787, refreshing every 6h
```

Then point the app at it: in the project root `.env` add
`EXPO_PUBLIC_API_URL=http://localhost:8787`, restart `npx expo start --web`,
and reload. Unset (or the server down) and the app uses its bundled list.

Checks: `npm test` (runs the real SQL against PGlite — no database needed) and
`npm run typecheck`.

## Not done yet / follow-ups

- **Hosting.** `render.yaml` at the project root sets it up on Render (New →
  Blueprint). `connect-src` already allows `https://*.onrender.com` and
  `https://api.shroo.uk`; any other host needs adding to `public/_headers`,
  `netlify.toml` and `vercel.json`.
- **The phone app** still uses its bundled list; only the website reads the
  server (swapping the list after start-up on native needs the index rebuilt
  in place).
- **Live price/stock checks** go through the server once the website knows its
  address (`GET /live/<shop domain>/<product handle>`, cached 5 minutes), so a
  visitor's browser only ever talks to Shroo. Without a hosted server they
  still go straight to each shop, as before.
- Sections 2–5 of the brief: account sync, Brevo sign-up, error relay.
