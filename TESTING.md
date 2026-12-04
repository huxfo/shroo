# Testing

Shroo's tests cover the **logic that would quietly corrupt data or mislead a
shopper if it broke** — what the app claims to know about price and stock,
catalogue search and lookup, size guidance, the wardrobe operations, the
persistence engine, and saved-item drift. UI rendering is deliberately out of
scope.

The largest group is the catalog layer, because that's where the app can mislead
someone: the tests exist to make sure an *unknown* value can never be rendered as
an available one. See `constants/catalog/README.md` for what went wrong before.

## Running

```bash
npm test                # run everything once
npm run test:watch      # re-run on change
npm run test:coverage   # with a coverage report (constants/ + contexts/ + hooks/)
npm run typecheck       # tsc --noEmit
```

## Stack

| tool | why |
|---|---|
| **jest-expo** | the Expo-maintained Jest preset — matches the SDK 57 / RN 0.86 transform, module mocks and environment. Nothing bespoke. |
| **@testing-library/react-native** | `renderHook` for the context providers (Wardrobe, Fit profile, Profile). No screens are rendered. |
| **@react-native-async-storage/async-storage/jest** | the official in-memory storage mock, wired in `jest.setup.js`. |

Config: `jest.config.js` (preset + `testMatch: __tests__/**/*.test.{ts,tsx}`),
`jest.setup.js` (AsyncStorage + a light `expo-video` stub).

## Layout

```
__tests__/
  helpers/
    factories.ts        deterministic makeProduct / makeWardrobeItem builders
    storage.ts          resetStorage / seedEnvelope / seedRaw / breakStorageIO
  fixtures/
    shopifyList.json    real `products.json` entries from all five shops
    shopifyDetail.json  a real `products/<handle>.js` response
  catalog/
    availability.test.ts  the honesty property: unknown never renders as available
    shopify.test.ts       the normaliser, against the recorded fixtures
    liveProvider.test.ts  unverified → verified → stale, with `fetch` stubbed
    search.test.ts        browse / search over the discovery index
    lookup.test.ts        resolveProduct / getCatalogProduct / unwrapId / sources
  sizing/
    sizeGuidance.test.ts  sizeGuidance + checkMeasurement (every branch)
  wardrobe/
    pureLogic.test.ts     normalizeCategory / sortWardrobe / wardrobeBucket
    operations.test.tsx   add / remove / move / rename / delete / undo / totals / persistence
  storage/
    engine.test.ts             loadPersisted / savePersisted / clearPersisted — all paths
    profileMigration.test.ts   migrateProfileV1toV2 + validateProfile
    fitProfileValidation.test.tsx  malformed fit-profile data, via the provider
  pricing/
    catalogDrift.test.ts  checkSavedItem (price/size/link drift) + relative dates
  links.test.ts           isValidHttpUrl + openExternal (never-throws)
```

## Conventions

- **Deterministic only.** Browse/search run against the bundled discovery index
  — a fixed file — and assert *behaviour* ("every result matches the query",
  "order is stable", "capped at 160"), never an exact count or a specific
  product.
- **No network, but real payloads.** Nothing makes a request: `fetch` is stubbed
  and the Shopify tests read `__tests__/fixtures/`. Those fixtures were
  **recorded from the live endpoints**, including their genuine per-variant
  sold-out flags, rather than hand-written — a hand-written fixture only proves
  the parser matches its author's assumptions. Where a URL matters we assert
  only its shape (`/^https?:\/\//`).
- **Unknown is asserted explicitly.** Any test touching price or stock checks
  both directions: that a confirmed reading is reported, *and* that an
  unconfirmed one is reported as unconfirmed rather than defaulted. The bug this
  guards against is a plausible-looking value standing in for a missing one.
- **Storage is reset per test** with `resetStorage()` in `beforeEach`; never rely
  on order. Use `seedEnvelope(key, version, data)` / `seedRaw(key, string)` to
  set up "what was persisted before", and `breakStorageIO('getItem' | 'setItem')`
  to make the next call fail.
- **Context logic is tested through the hook.** `renderHook(() => useWardrobe(),
  { wrapper })`, then `await waitFor(() => result.current.loaded)` before acting.
  This exercises the real reducers and the real `validate` on hydration without
  extracting anything from production code.
- **Warnings are signal.** The persistence layer `console.warn`s loudly on every
  failure — that's the contract. The storage suite spies on `console.warn` and
  asserts it fired; it is never silenced globally.

## What is **not** covered, and why

- **Screen rendering / navigation** — brittle, low value here; the logic the
  screens depend on is covered directly.
- **Shipping / tax / order totals** — Shroo takes no payment and places no
  orders. The only money maths is `priceValue` summation, in `wardrobeTotal`
  (covered, including unpriced items and mixed currencies).
- **The retailers' live responses.** The normaliser is tested against recorded
  payloads, but no test asserts what a shop returns *today* — that would make the
  suite depend on a third party's stock levels. Checking the endpoints still
  behave is a manual step; the shapes they must have are documented in
  `constants/catalog/README.md`.
- **`expo-image` / `expo-video` internals** — native modules; the retry/failure
  *state machine* is simple and lives in the component. Covered by manual QA.

## Adding a test

Put it under the matching `__tests__/<area>/` folder, name it `*.test.ts`
(`.tsx` if it needs a provider). Prefer importing the pure function directly; if
the logic only exists inside a context, use `renderHook` with the provider as
`wrapper` rather than moving code out of the context.
