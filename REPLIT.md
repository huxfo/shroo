# Shroo on Replit

## Getting it running

1. Create a new Repl → **Import from ZIP** (or upload this folder).
2. In the Shell: `npm install` (first time only — takes a few minutes).
3. Press **Run**. That runs `npm run replit` (Expo's web dev server on port 8081),
   and the site opens in Replit's webview.

Useful commands (Shell):

| Command | What it does |
|---|---|
| `npm run replit` | Start the dev site (same as Run) |
| `npm run typecheck` | TypeScript errors |
| `npm run lint` | Lint errors (React rules) |
| `npm test` | The test suite (437 tests, all passing) |
| `npm run build:web` | Build the website into `dist/` (what goes on Netlify) |
| `npm run fetch:stories` | Refresh the magazine stories from the shops' and Manchester feeds |

Versions: Node 22, Expo SDK 57 (docs: https://docs.expo.dev/versions/v57.0.0/).

## Known errors to fix

Everything below was already there before the latest changes; the site builds
and runs with them. Tests all pass.

### TypeScript (`npm run typecheck`) — one file, not used by the app

`scripts/calibrateShopSizing.ts` — 9 errors (lines 19, 76–88). It's the
offline sizing-calibration script, written against an older version of
`constants/fit/calibration.ts`: it imports `aggregate`, which no longer exists,
and reads `.indices` off the old `Statements` shape. Either update it to the
current calibration API or delete it (and the `calibrate:sizing` npm script).

### Lint (`npm run lint`) — React Compiler rules

| File | Line | Problem |
|---|---|---|
| `app/style.tsx` | 318 | `setState` called directly inside a `useEffect` |
| `app/wardrobe/[category].tsx` | 57 | a `useMemo`/`useCallback` the compiler can't preserve (dependency list doesn't match what it reads) |
| `components/BootSplash.tsx` | 9–11 | reads `ref.current` during render |
| `components/StorageNotice.tsx` | 34 | `setState` called directly inside a `useEffect` |
| `contexts/ProfileContext.tsx` | 223 | reads `ref.current` during render |
| `contexts/WardrobeContext.tsx` | 326 | reads `ref.current` during render |

How these are usually fixed (the same patterns used elsewhere in the code):
- **setState in an effect** → compute the value during render instead, or
  "adjust state during render" (compare against a stored previous value, as in
  `components/DepartmentShop.tsx` and `components/web/WebTopNav.tsx`), or move
  the update into the event handler that causes it.
- **Refs during render** → keep the value in state (`useState`) if the screen
  shows it, or only read the ref inside effects / event handlers.
- **Memoization** → make the dependency array list exactly what the function
  reads, or remove the manual `useMemo`/`useCallback` and let the compiler handle it.

## Backend: not built yet

`BACKEND_BRIEF.md` describes a server (catalogue API, account sync, email
sign-up, error relay, `/health`). **None of it exists in this project yet.**
Until it does, those features are off or clearly marked unavailable — see the
status table at the top of `BACKEND_BRIEF.md`. In short: data stays on the
device, the sign-up form is hidden unless `EXPO_PUBLIC_SIGNUP_ENDPOINT` is set,
and `/health.txt` only proves the website files are being served.

## Good to know

- **No secrets are included.** `.env.example` lists the variables; copy it to
  `.env` (or Replit **Secrets**) if you connect sign-in later.
- **Live data:** prices and stock come from each shop's public Shopify data in
  the browser. Shopify rate-limits per visitor across *all* Shopify shops, so
  heavy testing can briefly show "checking price…" / "couldn't confirm" — wait a
  few minutes.
- **Production hosting** is Netlify: build with `npm run build:web` and upload
  `dist/`. `public/_redirects`, `public/_headers` and `netlify.toml` handle
  product links and the security headers.
