# Catalog layer

Everything the app knows about **products and retailers** comes through this one
module. Screens and contexts import from `@/constants/catalog` and nothing else —
never a JSON file, a retailer, or `retailers.ts` directly.

```
constants/
  catalog/
    index.ts          ← the boundary. the only thing screens import.
    types.ts          ← CatalogProvider interface + shared types
    product.ts        ← the Product shape
    availability.ts   ← the Availability union — "do we know?" before "what is it?"
    categories.ts     ← product_type → category/icon (presentational only)
    status.ts         ← a product's freshness → a DataStatus
    live/
      shopify.ts      ← the live source: fetch + normalise twenty-seven shops' own JSON
      index.ts        ← the discovery index (what exists), built from the capture
      cache.ts        ← verified products + the timestamp they were verified at
      liveProvider.ts ← CatalogProvider over the two halves above
  retailers.ts        ← retailer metadata (home + search URLs)
  dataQuality.ts      ← the status model every trust-sensitive field maps to
  sizing.ts           ← status `estimated`: a size suggestion from the user's measurements
```

## The problem this layout exists to solve

The catalogue used to be a 4,200-product snapshot captured once, on 2026-08-26,
and bundled with the app — **and the gaps in it were filled in rather than
shown**:

- 1,625 products had no recorded in-stock sizes. The transform treated that as
  "everything is available".
- 700 (the whole H&M subset) had no size data at all. The transform invented a
  size run — `['XS','S','M','L','XL']` or a shoe run — and marked it all
  available.
- `material`, the product blurb and an A–D "wear-rating" were picked by hashing
  the product id against hard-coded lists, so every product asserted a fabric and
  an ethics grade nobody had checked.
- Fit reviews came from 16 invented shopper handles, and creator profiles and
  follower counts were fictional — any Instagram handle typed into search
  generated a profile for it.

Status pills labelled some of this "demo", but a shopper reading a price, a size
chart and a sold-out marker had no way to tell a real value from a filled-in one.
The fabricated fields are now **gone rather than labelled**, and the real ones
are **read from the shops**.

## Discovery and confirmation are separate

Measured against the shops' live endpoints:

| | `products.json` (discovery) | `products/<handle>.js` (confirmation) |
|---|---|---|
| what it gives | a page of up to 250 products | one product, right now |
| throttling | **strict** — a few pages earns `429` with `retry-after: 60` | none seen: 30 sequential requests in 7s |
| latency | ~1.6MB per page | ~230ms; 12 in parallel in ~560ms |
| used for | nothing at runtime | **every price and stock figure the app shows** |

So the feed can't wait on discovery, and doesn't:

1. **The discovery index** (`live/index.ts`) reuses the bundled capture for the
   things that don't go stale misleadingly — titles, handles, images, categories
   — for the 15,284 products from the twenty-seven shops with a readable source that
   are actually clothing or shoes (`isClothingOrShoes` in `categories.ts` drops the
   rest — bags, jewellery, belts, hats, sunglasses, beauty, home goods, gift cards,
   pin badges and the like — before they ever become an entry). Every price and
   stock value in the raw capture is dropped on the floor here regardless.
2. **Confirmation** (`live/shopify.ts`) reads the shop's own endpoint per product
   as the user looks at it: visible feed tiles, an opened listing, every row of
   the shopping list. `hooks/useLiveProducts` drives it and batches the results.

A product therefore moves through three states, and a screen can always tell
which it's in:

| state | `price` | `availability` | `verifiedAt` |
|---|---|---|---|
| indexed | `undefined` | `known: false`, `not-checked` | `undefined` |
| verified | the shop's price | `known: true` + per-size stock | set |
| stale / failed | `undefined` | `known: false` + the reason | `undefined` |

A cached entry older than `FRESH_MS` (15 min) is **downgraded, not served** — its
price is stripped and its size run becomes `sizesSeen`, so a stale read can never
look current.

## Availability is a union, not an array

`availability.ts` is the heart of the fix. The old shape — `sizesInStock:
string[]` — could not distinguish "nothing is in stock" from "we never asked",
and the old code resolved that ambiguity in the shopper's face by assuming
everything was available. Now:

```ts
type Availability =
  | { known: true;  sizesAll: string[]; sizesInStock: string[]; inStock: boolean; checkedAt: number }
  | { known: false; reason: UnknownReason; sizesSeen?: string[]; seenAt?: number };
```

There's no way to read a size list without first answering "do we know?", and
`sizeState(size, a)` returns `'in-stock' | 'sold-out' | 'unknown'` — three
states, rendered three different ways. The unknown branch carries *why*
(`no-live-source`, `not-checked`, `check-failed`, `delisted`) so the UI can say
the honest thing instead of a generic shrug.

## Retailers we can't read

| shop | source | in the feed? |
|---|---|---|
| Princess Polly, Edikted, White Fox, Motel Rocks, Oh Polly, Jigsaw, Sabo Skirt, Tiger Mist, Peppermayo, Public Desire, Femme Luxe, Lounge, Missy Empire, Rebellious Fashion, Beginning Boutique, True Classic, Taylor Stitch, Percival, Sixth June, Mack Weldon, Killstar, Dolls Kill, Disturbia, Kate's Clothing, Punk Rock Shop, RollerSnakes | own Shopify storefront JSON | yes |
| H&M | none readable — `403` to non-browser clients, even on the homepage | **no** |
| Zara | same | **no** |

H&M's 700 products are **not indexed**: there is no way to confirm a price or a
size for them, and an unconfirmable product in a shopping feed is the thing being
fixed. H&M and Zara remain in `retailers.ts` as search destinations, and
`unverifiableProduct()` exists so an already-saved H&M item still resolves — as
an object with no price and `no-live-source` availability. Putting them back in
the feed needs a licensed feed or a partner API, not a scrape.

## Department (`Product.gender`)

Read from each shop's own per-product tags at capture time, not inferred from
the brand or the title — most shops don't tag it at all, and absence means
exactly that, never "unisex". Where a shop ties gender to its own tag
vocabulary one-for-one (Sixth June's `Gender-Men`/`Gender-Women`, Killstar's
`MENS`/`WOMENS`, Blackcraft's `Men's`/`Women's`, RollerSnakes's
`GENDER_Mens`/`GENDER_Womens` — which also has a `GENDER_Kids` this app has no
bucket for and so leaves untagged), both sides are captured; Disturbia and
Punk Rock Shop tag one or both sides inconsistently (Disturbia only ever
tagged women's in the sample taken; Punk Rock Shop tags men's far more often
than women's). Where a menswear-branded shop (True Classic, Taylor Stitch,
Percival) only tags the items it bothers to tag, coverage is partial even
though the whole catalogue is menswear — a product with no tag still shows as
"not stated", not assumed from the shop's own branding. Mack Weldon, Dolls
Kill and Kate's Clothing publish no gender tag on anything sampled, so none
of their products carry one.

Since Dec 2026 tags are read by `constants/catalog/live/gender.ts`, which splits
them into plain words (so `Gender_Mens` and `categoryfields:mens` count), skips
`...|FALSE` and size-guide tags (Rokit tags every piece `ATT|Mens|TRUE/FALSE`
and `ATT|Womens|TRUE/FALSE`), and stores `'unisex'` for a piece tagged for both
sides, which then shows on both shop pages. Before this, a piece tagged for both
counted as women's only, and underscore tags were missed.

## New in (`IndexEntry.createdAt`)

The "new in" feed (`app/(tabs)/index.tsx`, `newArrivalProducts` in
`index.ts`) is every shop's own `created_at` from `products.json`, not a
guess — captured the same way as everything else in the discovery index, so
it goes stale on the same bundled-capture cycle. About 14,500 of the current
~18,300 raw capture entries have one; the rest (mostly items that fell out of
a store's most recent pages between the original capture and when dates were
added) are simply absent, never defaulted to "now". It deliberately ignores
`Product.gender` — "new in" is every department, same as "both" — and the
screen reshuffles its display order once per mount so the same pool doesn't
look identical on every reload.

## One shop lies about stock

Princess Polly's edge answers an unrecognised client with a **valid-looking
payload in which every variant is `available: false`**, while a browser sees the
same product fully in stock. Verified by hand: `curl` gets `[true × 7]` and
Node's `fetch` gets `[false × 7]` for the same URL, same second — not a header,
not HTTP version, not a redirect. The original four — Edikted, White Fox, Motel
Rocks, Oh Polly — match a browser exactly, including their genuine per-size
sold-out flags; the sixteen added since haven't each been individually checked for
this specific quirk, which is exactly why `trustedAvailabilityOf`'s host-trust
mechanism (above) treats every host as unproven by default rather than assuming
a new one behaves like the shops that came before it.

A suppressed response is indistinguishable from a real sell-out if you just read
the flags, so `trustedAvailabilityOf` doesn't. **A host earns trust the moment it
returns any product with something in stock** — suppression can't produce that —
and until then a "nothing is buyable" reading is reported as `check-failed`,
not as sold out. Partial availability proves honesty by itself.

The cost is a conservative "couldn't confirm" on a genuinely sold-out product
opened before any in-stock one; it self-corrects as soon as anything else loads.
That's the right way to be wrong here. **This may behave differently on a real
device** — iOS and Android use their own networking stacks, so Princess Polly may
well answer them like a browser. The guard makes the app safe either way.

## Being a good client

`live/shopify.ts` runs requests in two lanes per host:

- **detail** — 4 concurrent, no enforced gap. What the feed rides on.
- **bulk** — serialised, 1s gap, 2 attempts. For anything touching
  `products.json`.

`429`/`5xx` are retried with exponential backoff, but only while the wait is
short: a shop asking for 60 seconds marks the host **cold** and fails fast, so a
caller is never left hanging and the UI reports "couldn't check" immediately
instead of spinning.

## Data-quality status

Four statuses in `constants/dataQuality.ts` — `verified` · `stale` ·
`estimated` · `unavailable` — rendered by `<DataStatusPill>` /
`<DataStatusNote>`. Nothing is `demo` any more because nothing is invented.

Retailer-sourced fields (price, availability, link, colour, material,
description) take the **product's** status via `productStatus(product)` —
freshness is per product now, so there is no global value to read. The one
Shroo-derived field, the size suggestion in `sizing.ts`, is always `estimated`;
it works from the user's own measurements and the retailer's published size run,
and it never claims a size is in stock.

## The interface

| method | purpose |
|---|---|
| `info` | `CatalogInfo` — drives UI labels |
| `browse(options?)` | a slice of the index for the feed; unverified unless cached |
| `search(query, options?)` | ranked matches over title, brand and category |
| `getProduct(id)` | one product from cache or index — **a cache read, never network** |
| `listRetailers()` | only retailers this provider can actually read |
| `getRetailer(key)` | retailer metadata by id or `brand` |
| `reportProduct(report)` | fire-and-forget "this looks wrong"; also triggers a re-read |
| `revalidate(id)` | **async** — ask the shop now; resolves verified *or a reason* |
| `canVerify(key)` | whether a retailer is readable at all |
| `hydrate()` | load the persisted cache, confirm each shop's currency |

The synchronous methods are a cache read by design. `revalidate` is the only one
that talks to a retailer, and it's async precisely so a screen must render the
unverified state first — which is why a screen can't accidentally present
unverified data as verified.

## Swapping in a licensed feed

`setCatalog(nextProvider)` in `index.ts`, and nothing else changes. A provider
that is always current implements `revalidate` as a no-op returning the cached
product with a fresh `verifiedAt`. A provider covering H&M/Zara just indexes
them, and `canVerify` starts returning true.

## Tests

| file | what it covers |
|---|---|
| `__tests__/catalog/availability.test.ts` | the honesty property: unknown never renders as available |
| `__tests__/catalog/shopify.test.ts` | the normaliser against **real recorded payloads** from all five shops (`__tests__/fixtures/`), including the suppression guard |
| `__tests__/catalog/liveProvider.test.ts` | the unverified → verified → stale transitions, with `fetch` stubbed |
| `__tests__/catalog/search.test.ts` | browse/search over the index, and that an unchecked product claims nothing |
| `__tests__/pricing/catalogDrift.test.ts` | saved-item drift, and that "couldn't check" is never reported as "no change" |

Fixtures are recorded from the live endpoints rather than hand-written: a
hand-written fixture only proves the parser matches its author's assumptions.
