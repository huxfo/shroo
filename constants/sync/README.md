# Account sync

> **Dec 2026: profiles are live for wardrobes.** Signing in (Clerk, emailed
> 6-digit code, no passwords; `app/sign-in.tsx`) saves the wardrobe store to
> the shopper's account via `functions/api/account/wardrobe.ts` (D1 table
> `account_data`, created on first use), through `accountProvider.ts` and
> `hooks/useWardrobeSync.ts`. Only the wardrobe store syncs; fit profile,
> profile posts and search history stay on the device. Wardrobe names merge
> last-write-wins on `categoriesUpdatedAt` (so a deleted wardrobe stays
> deleted); pieces merge per item as below. Signing out saves, then clears
> the wardrobes from the device. Setup steps: `PROFILES.md` at the repo root.
> Where this file disagrees with the code below, the code wins.

Shroo is offline-first: everything works with no account, no network, and no
server. This module makes every local store **sync-ready** — shaped so it can
be reconciled with a server copy — without requiring a server to exist. Today
there isn't one; identity (Clerk) and data sync (this module) are deliberately
separate concerns, wired together by `contexts/AuthContext.tsx`.

## The four states this design covers

| state | what it means |
|---|---|
| **anonymous local state** | the default. No sign-in, no `AuthContext` involvement. Every store's data belongs to `'local'` — this device only. |
| **authenticated user state** | signed in with Clerk. `AuthContext` tracks one persisted flag (`shroo.linkedUserId`) — not a per-store owner — because there's exactly one account model here: a device is linked to one account or it isn't. |
| **first-login merge** | the moment a device transitions anonymous → linked (fresh sign-in, or a returning user on a new device). Runs once per account per install. |
| **conflict resolution** | what happens on every *subsequent* sync, when the same record has been touched on two devices. |

## The merge strategy

Every store's persisted records carry the same metadata (`constants/sync/types.ts`):

```ts
type RecordMeta = { rev: number; updatedAt: number; deviceId: string; deletedAt?: number };
```

`rev` is a per-record edit counter, `updatedAt` a client timestamp, `deletedAt`
a **tombstone** — a delete is a flag, not a vanished row, so a later sync can
still compare it against an edit made elsewhere.

Three generic primitives (`constants/sync/merge.ts`, unit-tested in
`__tests__/sync/merge.test.ts`) build every store's merge:

- **`mergeRecord(local, remote)`** — one record that may exist on either side.
  The newer `updatedAt` wins; a genuine tie (two offline devices editing at the
  same instant) breaks on the higher `rev`, then favors local for stability.
  Never invents data — missing on one side just means "take the other side."
- **`mergeCollections(local, remote)`** — two id-keyed maps, unioned via
  `mergeRecord` per id. Used by **wardrobe items**, **profile posts**, and
  **search-history entries**. `liveRecords()` drops tombstones for rendering.
- **`mergeArrayUnion(a, b, keyFn?)`** — de-duplicated union of a plain array.
  Used for additive, low-stakes preferences (the selected style tags) where
  "conflict" isn't a real concept: true on either device should mean true after
  the merge.
- **`mergeBlobLWW(local, remote)`** — whole-value last-write-wins for a single
  blob (**fit profile**, **profile identity**). Field-level merging isn't worth
  the complexity for data edited as one action — "take the newer edit in
  full" is the honest, explainable outcome, not a mix of half of each.

**First login and every later sync run the exact same merge function.** First
login is just "merge local against whatever the account currently holds" —
which happens to often be empty. There's no separate import path to get wrong.

### Per-store strategy

| store | shape | strategy |
|---|---|---|
| **wardrobe** (`WardrobeContext`) | items keyed by id + a flat category list | `mergeCollections` on items (tombstoned deletes); `mergeArrayUnion` on category names (case-insensitive) |
| **fit profile / style preferences** (`StylePreferencesContext`) | one blob | `mergeBlobLWW` on the whole blob, **except** `selected` (style tags), which always `mergeArrayUnion` regardless of which side "wins" |
| **profile** (`ProfileContext`) | identity blob + posts keyed by id | identity: `mergeBlobLWW`. posts: `mergeCollections` (tombstoned deletes). `settings` (the closet/picks toggle) is **not part of the merge shape at all** — structurally excluded, not just left alone by convention, because it's a device preference that should never travel |
| **search history** (`SearchHistoryContext`) | entries keyed by normalized query | `mergeCollections`, capped to the newest 25 by `updatedAt`. No tombstones — clearing history is a local, low-stakes action; losing an old, low-value search on merge is an acceptable trade for staying simple |
| **saved items** | = wardrobe items | (same as wardrobe) |

## Sign-out

Sign-out **never deletes local data**. It clears the one `shroo.linkedUserId`
flag — every store goes back to being "anonymous local state," exactly like a
fresh install, but with everything still there. It merges again, against the
same account, the next time the user signs back in.

## Account deletion and export

Two distinct, separately-triggered actions (`contexts/AuthContext.tsx`,
`app/account.tsx`):

- **`exportData()`** — a JSON document of every local store, built from live
  context state. Works with no account at all; it's a local feature, not a
  sync feature. The account screen shares it as plain text (`Share.share`),
  matching how the rest of the app already shares things (the checkout list,
  a profile's picks summary) — never a downloadable-file link.
- **`deleteAccount()`** — removes the Clerk identity (`user.delete()` —
  requires "allow users to delete their account" enabled in the Clerk
  Dashboard) and asks the sync provider to erase server-side data
  (`deleteAccountSyncData`). **Does not touch local data** unless the user
  separately confirms "erase everything from this device" — a distinct,
  explicitly-confirmed action (`eraseLocalData()`, which resets every store via
  its own already-registered recovery callback — the same mechanism
  `StorageNotice`'s "start fresh" uses for a corrupted store).

## The provider boundary

`constants/sync/` mirrors `constants/catalog/`'s shape on purpose — the same
lesson applies: screens and contexts never talk to a backend directly.

```
constants/sync/
  types.ts          ← RecordMeta / Synced<T> / SyncProvider interface
  merge.ts          ← the generic merge engine (tested in isolation)
  localProvider.ts  ← the active provider today — see below
  index.ts          ← the boundary: pullStore / pushStore / setSyncProvider
```

**`localOnlyProvider` is real code, not a stub that fakes success.** There is
genuinely no backend yet, so `pull` always resolves `null` and `push` just
echoes the revision back. Every store's `applyRemoteMerge(null)` is a no-op,
so the app behaves exactly as it did before this module existed. Swapping in a
real backend is `setSyncProvider(realProvider)` — the merge engine, the
contexts, and the account screen don't change.

### What's next, if a backend gets wired up

Clerk is real, working identity. It intentionally does not include a
database — Convex is the natural pairing (first-class Clerk integration,
real-time, good Expo support), though Supabase or a custom API work too. A
real provider needs to:

1. Implement `SyncProvider` (`pull` / `push` / `deleteAccountData`) against
   that backend, keyed by `storeKey` + the Clerk user id.
2. Call `setSyncProvider(yourProvider)` once at startup.
3. Nothing else changes — `AuthContext`'s first-login effect, every store's
   `applyRemoteMerge`, and the account screen already call through the
   boundary functions (`pullStore` / `pushStore`), not a provider directly.

One gap worth closing at that point: wardrobe and profile tombstones aren't
part of their contexts' *public* API (deliberately hidden from the UI), so
`AuthContext`'s first-login push currently sends only the live view. A real
provider integration should either expose tombstones for pushing, or move the
push call inside each context (which already has them).

## Why not per-store ownership?

An earlier draft of this design gave every store its own `ownerId`. Cut in
favor of one global link flag: Shroo has exactly one account model, and
there's no scenario where the wardrobe is synced to an account but the profile
isn't. Per-store ownership would have been unused generality.
