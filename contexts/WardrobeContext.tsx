import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { track } from '@/constants/analytics';
import { registerProductSource, unknownAvailability } from '@/constants/catalog';
import { getDeviceId, getDeviceIdSync } from '@/constants/deviceId';
import type { Availability, Product } from '@/constants/catalog';
import { describeMoneyTotal, formatMoneyTotal, repairMoney, sumMoney, type MoneyTotal } from '@/constants/money';
import {
  clearPersisted,
  isFiniteNum,
  isNonEmptyStr,
  isRecord,
  isStr,
  loadPersisted,
  registerRecovery,
  savePersisted,
  strArray,
  type StoreConfig,
} from '@/constants/storage';
import { liveRecords, mergeArrayUnion, mergeCollections, type Synced, type SyncedCollection } from '@/constants/sync';

export const UNSORTED = 'Unsorted';

/** Occasion presets offered when a user makes a new section. */
export const SUGGESTED_CATEGORIES = ['Winter clothes', 'Wedding outfit', 'Summer holiday', 'Work', 'Festival', 'Going out'];

/**
 * `rev` / `updatedAt` / `deviceId` are sync metadata (see `constants/sync`) —
 * additive fields, every existing reader of a `WardrobeItem` is unaffected.
 * A deleted item isn't kept in `items` at all; it moves to `tombstones`
 * instead (full data + a `deletedAt`), so a future merge can compare it
 * against a same-id edit made elsewhere and decide which one is newer.
 */
/**
 * A saved item keeps the whole Product, so `price` here is **the price when it
 * was saved**, not the current one — the shopping list re-checks it and shows
 * the difference rather than presenting the old number as today's.
 */
/**
 * `wardrobes` lists every wardrobe the piece is in — a piece can be in as many
 * as the shopper likes (a coat in both "this winter" and "work"). An empty
 * list means it's saved but not in a wardrobe yet ("Unsorted").
 */
export type WardrobeItemCore = Product & { wardrobes: string[]; savedAt: number };
export type WardrobeItem = Synced<WardrobeItemCore>;

/**
 * `categoriesUpdatedAt` is when the list of wardrobe names last changed on
 * this device. Two devices' lists merge last-write-wins on it, so a wardrobe
 * deleted on a phone stays deleted instead of coming back from the laptop.
 */
type State = {
  items: WardrobeItem[];
  userCategories: string[];
  categoriesUpdatedAt: number;
  tombstones: SyncedCollection<WardrobeItemCore>;
};

/** What a signed-in shopper's account keeps: the whole wardrobe store, deletes included. */
export type WardrobeSnapshot = State;

const DEFAULTS: State = { items: [], userCategories: [], categoriesUpdatedAt: 0, tombstones: {} };

/** An empty wardrobe store, e.g. for clearing a device after signing out. */
export const EMPTY_WARDROBE: WardrobeSnapshot = DEFAULTS;

// --- category name handling ------------------------------------------------

/** Trim and collapse internal whitespace — the stored form of a section name. */
export function normalizeCategory(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** Two names refer to the same section (ignores case + surrounding/inner whitespace). */
function sameCategory(a: string, b: string): boolean {
  return normalizeCategory(a).toLowerCase() === normalizeCategory(b).toLowerCase();
}

const isUnsorted = (name: string): boolean => sameCategory(name, UNSORTED);

/** The name to actually use for `raw`: an existing section it matches, else the normalized new name. */
function canonical(raw: string, userCategories: string[]): string {
  const norm = normalizeCategory(raw);
  if (isUnsorted(norm)) return UNSORTED;
  return userCategories.find((c) => sameCategory(c, norm)) ?? norm;
}

/** Dedupe a list of section names (case/whitespace-insensitive), keeping first-seen casing. */
function dedupeCategories(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const n = normalizeCategory(raw);
    if (!n || isUnsorted(n)) continue;
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}

// --- sorting -------------------------------------------------------------

export type WardrobeSort = 'recent' | 'price-asc' | 'price-desc' | 'brand';

export const WARDROBE_SORTS: { key: WardrobeSort; label: string }[] = [
  { key: 'recent', label: 'recent' },
  { key: 'price-asc', label: 'price ↑' },
  { key: 'price-desc', label: 'price ↓' },
  { key: 'brand', label: 'brand' },
];

/**
 * Stable, deterministic sort — ties always break on id so order never jitters.
 * Items with no confirmed price sort to the end of either price order rather
 * than being treated as free.
 */
export function sortWardrobe(items: WardrobeItem[], mode: WardrobeSort): WardrobeItem[] {
  const id = (a: WardrobeItem, b: WardrobeItem) => a.id.localeCompare(b.id);
  const recent = (a: WardrobeItem, b: WardrobeItem) => b.savedAt - a.savedAt || id(a, b);
  const byPrice = (a: WardrobeItem, b: WardrobeItem, dir: 1 | -1) => {
    const av = a.priceMinor;
    const bv = b.priceMinor;
    if (av === undefined && bv === undefined) return recent(a, b);
    if (av === undefined) return 1;
    if (bv === undefined) return -1;
    // Minor units compare the same way major units would — this doesn't
    // convert currencies, so a $20 item and a £20 item sort as equal-ish
    // numbers, not equal value. No worse than before; see `wardrobeTotal`
    // below for where currency actually has to be kept apart.
    return (av - bv) * dir || recent(a, b);
  };
  const arr = [...items];
  switch (mode) {
    case 'price-asc':
      return arr.sort((a, b) => byPrice(a, b, 1));
    case 'price-desc':
      return arr.sort((a, b) => byPrice(a, b, -1));
    case 'brand':
      return arr.sort((a, b) => a.brand.localeCompare(b.brand) || a.title.localeCompare(b.title) || id(a, b));
    case 'recent':
    default:
      return arr.sort(recent);
  }
}

// --- totals --------------------------------------------------------------

/**
 * What a set of saved items adds up to — see `constants/money.ts` for why this
 * is `sumMoney` over `{ priceMinor, currency }` rather than adding up a plain
 * `number`. Two bugs that shape fixed:
 *
 *   - amounts from shops trading in different currencies no longer get added
 *     together under one hard-coded `$` — Motel Rocks and Oh Polly price in
 *     GBP, so a total is a list of *per-currency* amounts;
 *   - items with no confirmed price are counted in `unpriced`, never folded
 *     into a part as if they cost nothing.
 *
 * `currency` lives on `Product` (see `constants/catalog/product.ts`), and
 * `WardrobeItemCore` is `Product & {...}` — so a saved item carries its
 * currency for free, through the type, not through re-parsing a display
 * string every time a total is computed.
 */
export type WardrobeTotal = MoneyTotal;

export function wardrobeTotal(items: WardrobeItem[]): WardrobeTotal {
  return sumMoney(items);
}

/** A total as one short string, e.g. "$120.00 + £45.00" or "no confirmed prices". */
export const formatTotal = formatMoneyTotal;

/** The full line, including how many items couldn't be priced. */
export const describeTotal = describeMoneyTotal;

// --- persistence ---------------------------------------------------------

/**
 * Rebuild an item's availability from storage.
 *
 * Items saved by an earlier build carry a bare `sizesInStock: string[]` — and
 * that array was the bug: it was filled with the whole size run whenever stock
 * was unknown, so a stored "all sizes available" means nothing. It's migrated to
 * `sizesSeen` on an *unknown* availability, dated to when the item was saved:
 * sizes we once saw offered, with no claim that any of them can be bought.
 */
function repairAvailability(v: Record<string, unknown>, savedAt: number): Availability {
  const stored = v.availability;
  if (isRecord(stored)) {
    if (stored.known === true) {
      // A confirmed read is only meaningful with the timestamp that dates it.
      const checkedAt = isFiniteNum(stored.checkedAt) ? stored.checkedAt : undefined;
      const sizesAll = strArray(stored.sizesAll);
      const sizesInStock = strArray(stored.sizesInStock);
      if (checkedAt !== undefined) {
        return {
          known: true,
          sizesAll,
          sizesInStock,
          inStock: sizesAll.length === 0 ? stored.inStock === true : sizesInStock.length > 0,
          checkedAt,
        };
      }
      return unknownAvailability('not-checked', sizesAll.length ? sizesAll : sizesInStock, savedAt);
    }
    if (stored.known === false) {
      const reason = stored.reason;
      const valid = reason === 'no-live-source' || reason === 'check-failed' || reason === 'delisted';
      return unknownAvailability(
        valid ? reason : 'not-checked',
        strArray(stored.sizesSeen),
        isFiniteNum(stored.seenAt) ? stored.seenAt : savedAt,
      );
    }
  }
  return unknownAvailability('not-checked', strArray(v.sizesInStock), savedAt);
}

/**
 * The wardrobes an item is in. Data saved before items could be in several
 * wardrobes carries a single `category` string instead; it becomes a list of
 * one (or none, for "Unsorted").
 */
function repairWardrobes(v: Record<string, unknown>): string[] {
  const raw = Array.isArray(v.wardrobes) ? strArray(v.wardrobes) : isNonEmptyStr(v.category) ? [v.category] : [];
  return dedupeCategories(raw);
}

/** Keep an item if it's still renderable; repair the fields the UI relies on. */
function repairItem(v: unknown): WardrobeItem | null {
  if (!isRecord(v) || !isNonEmptyStr(v.id) || !isNonEmptyStr(v.title) || !isNonEmptyStr(v.image)) return null;
  const savedAt = isFiniteNum(v.savedAt) ? v.savedAt : Date.now();
  return {
    ...(v as Record<string, unknown>),
    id: v.id,
    title: v.title,
    image: v.image,
    wardrobes: repairWardrobes(v),
    savedAt,
    brand: isStr(v.brand) ? v.brand : 'shop',
    ...repairMoney(v),
    productUrl: isStr(v.productUrl) ? v.productUrl : '',
    storeId: isStr(v.storeId) ? v.storeId : 'shop',
    icon: isStr(v.icon) ? v.icon : 'shirt-outline',
    availability: repairAvailability(v, savedAt),
    verifiedAt: isFiniteNum(v.verifiedAt) ? v.verifiedAt : undefined,
    // Sync metadata (added without a schema-version bump, same as every other
    // additive field here) — data saved before this existed gets a baseline.
    rev: isFiniteNum(v.rev) ? v.rev : 0,
    updatedAt: isFiniteNum(v.updatedAt) ? v.updatedAt : savedAt,
    deviceId: isNonEmptyStr(v.deviceId) ? v.deviceId : 'legacy',
  } as WardrobeItem;
}

/**
 * Repair the tombstone map. Each entry is a full deleted item (so a future
 * merge can still compare it against a same-id edit made elsewhere) plus a
 * `deletedAt`; anything missing one is dropped rather than guessed at.
 */
function repairTombstones(v: unknown): SyncedCollection<WardrobeItemCore> {
  if (!isRecord(v)) return {};
  const out: SyncedCollection<WardrobeItemCore> = {};
  for (const [id, raw] of Object.entries(v)) {
    if (!isRecord(raw) || !isFiniteNum(raw.deletedAt)) continue;
    const item = repairItem(raw);
    if (item && item.id === id) out[id] = { ...item, deletedAt: raw.deletedAt };
  }
  return out;
}

const store: StoreConfig<State> = {
  key: 'shroo.wardrobe',
  version: 1,
  label: 'wardrobe',
  defaults: DEFAULTS,
  legacyKey: 'shroo.wardrobe.v1',
  migrations: {},
  validate: (raw) => {
    if (!isRecord(raw)) return null;
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    let items = rawItems.map(repairItem).filter((x): x is WardrobeItem => x !== null);
    const tombstones = repairTombstones(raw.tombstones);

    // legacy shape uses `categories`, the envelope uses `userCategories`.
    const categories = dedupeCategories(strArray(raw.categories ?? raw.userCategories));

    // Fold each item's wardrobes onto their canonical names; make sure every
    // referenced wardrobe exists in the list so nothing goes missing.
    const known = new Map(categories.map((c) => [c.toLowerCase(), c]));
    items = items.map((it) => ({
      ...it,
      wardrobes: it.wardrobes.map((w) => {
        const match = known.get(w.toLowerCase());
        if (match) return match;
        known.set(w.toLowerCase(), w);
        categories.push(w);
        return w;
      }),
    }));

    const categoriesUpdatedAt = isFiniteNum(raw.categoriesUpdatedAt) ? raw.categoriesUpdatedAt : 0;
    return { data: { items, userCategories: categories, categoriesUpdatedAt, tombstones }, clean: items.length === rawItems.length };
  },
};

/** A wardrobe snapshot from somewhere else (an account), checked and repaired the same way as one read from disk. */
export function repairWardrobeSnapshot(raw: unknown): WardrobeSnapshot | null {
  return store.validate(raw)?.data ?? null;
}

/** Deleted pieces are remembered this long, so every device has time to hear about the delete. */
const TOMBSTONE_KEEP_MS = 180 * 24 * 60 * 60 * 1000;

/**
 * Two copies of a wardrobe (this device, and the account) merged into one.
 * Pure and order-independent: pieces merge one by one (newest edit wins, a
 * delete is an edit), the list of wardrobe names comes from whichever side
 * changed it last, and any wardrobe a kept piece is still in is never lost.
 */
export function mergeWardrobeState(local: WardrobeSnapshot, remote: WardrobeSnapshot, now = Date.now()): WardrobeSnapshot {
  const all = (st: WardrobeSnapshot) => {
    const out: SyncedCollection<WardrobeItemCore> = { ...st.tombstones };
    for (const it of st.items) out[it.id] = it;
    return out;
  };
  const merged = mergeCollections(all(local), all(remote));
  const items = liveRecords(merged).sort((a, b) => b.savedAt - a.savedAt || (a.id < b.id ? -1 : 1));
  const tombstones: SyncedCollection<WardrobeItemCore> = {};
  for (const [id, r] of Object.entries(merged)) if (r.deletedAt && now - r.deletedAt < TOMBSTONE_KEEP_MS) tombstones[id] = r;

  const newer =
    local.categoriesUpdatedAt === remote.categoriesUpdatedAt
      ? null
      : local.categoriesUpdatedAt > remote.categoriesUpdatedAt
        ? local
        : remote;
  let userCategories = newer
    ? dedupeCategories(newer.userCategories)
    : mergeArrayUnion(local.userCategories, remote.userCategories, (c) => normalizeCategory(c).toLowerCase());
  for (const it of items) {
    for (const w of it.wardrobes) if (!userCategories.some((c) => sameCategory(c, w))) userCategories = [...userCategories, w];
  }
  return {
    items,
    userCategories,
    categoriesUpdatedAt: Math.max(local.categoriesUpdatedAt, remote.categoriesUpdatedAt),
    tombstones,
  };
}

/** A stable text form of a snapshot, for "are these two the same?" checks (ignores item order and key order). */
export function wardrobeSnapshotKey(st: WardrobeSnapshot): string {
  const stable = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(stable);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      return Object.fromEntries(Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => [k, stable(o[k])]));
    }
    return v;
  };
  const items = [...st.items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return JSON.stringify(stable({ ...st, items }));
}

/** A new list of wardrobes with `raw` added (canonical spelling), and the wardrobe list to match. */
function withWardrobe(s: State, wardrobes: string[], raw: string) {
  const name = canonical(raw, s.userCategories);
  if (!name || isUnsorted(name)) return { wardrobes, userCategories: s.userCategories };
  return {
    wardrobes: wardrobes.some((w) => sameCategory(w, name)) ? wardrobes : [...wardrobes, name],
    userCategories: s.userCategories.some((c) => sameCategory(c, name)) ? s.userCategories : [...s.userCategories, name],
  };
}

/** `item` unsaved: out of `items`, into `tombstones` so a sync can see the delete. */
function tombstone(s: State, item: WardrobeItem, deviceId: string): State {
  const now = Date.now();
  return {
    ...s,
    items: s.items.filter((it) => it.id !== item.id),
    tombstones: { ...s.tombstones, [item.id]: { ...item, rev: item.rev + 1, updatedAt: now, deviceId, deletedAt: now } },
  };
}

// --- undo --------------------------------------------------------------

type UndoAction =
  | { kind: 'remove-item'; item: WardrobeItem }
  | { kind: 'take-out'; id: string; name: string }
  | { kind: 'remove-category'; name: string; itemIds: string[]; dropped: WardrobeItem[] };

type UndoEntry = { nonce: string; label: string; action: UndoAction };

export const UNDO_MS = 6500;

// --- context ---------------------------------------------------------

type WardrobeValue = {
  items: WardrobeItem[];
  /** For the overview — Unsorted is hidden when it holds nothing. */
  categories: string[];
  /** Always [Unsorted, ...wardrobes]. */
  allCategories: string[];
  loaded: boolean;
  isSaved: (id: string) => boolean;
  /** O(1) saved lookup for lists — stable identity until items change. */
  savedIds: ReadonlySet<string>;
  /** Case/whitespace-insensitive check — for "already exists" UI. */
  categoryExists: (name: string) => boolean;
  /** Is this piece in that wardrobe? */
  isIn: (id: string, wardrobe: string) => boolean;
  /**
   * Save a piece if it isn't saved, or take it out of everything if it is.
   * With no wardrobe given it goes in Unsorted.
   */
  toggle: (product: Product, category?: string) => void;
  /** Put a piece in a wardrobe as well as any it's already in (saving it if needed). */
  addTo: (product: Product, wardrobe: string) => void;
  /** Picks (or changes) the size of a saved piece, so "buy all" can put it in the cart. */
  setSize: (id: string, size: string) => void;
  /**
   * Take a piece out of one wardrobe only, leaving it in the others. With
   * `dropIfLast`, a piece that was only in this wardrobe is unsaved instead
   * (undoable), rather than left in Unsorted.
   */
  takeOut: (id: string, wardrobe: string, opts?: { dropIfLast?: boolean }) => void;
  /** Unsave a piece entirely, from every wardrobe (undoable). */
  remove: (id: string) => void;
  addCategory: (name: string) => void;
  renameCategory: (from: string, to: string) => void;
  /**
   * Delete a wardrobe. Its pieces stay saved (in their other wardrobes, or
   * Unsorted) — unless `withPieces`, for a wardrobe that's been bought: then
   * pieces that were only in it are unsaved too. Undoable either way.
   */
  removeCategory: (name: string, opts?: { withPieces?: boolean }) => void;
  itemsIn: (category: string) => WardrobeItem[];
  categoryTotal: (category: string) => WardrobeTotal;
  total: WardrobeTotal;
  /** A just-undone-able action, or null. Drives the undo bar. */
  pendingUndo: { nonce: string; label: string } | null;
  undoLast: () => void;
  clearUndo: () => void;
  /** Sync-only: this device's whole wardrobe store, deletes included. See `hooks/useWardrobeSync`. */
  syncSnapshot: () => WardrobeSnapshot;
  /** Sync-only: replace local state with an already-merged snapshot. */
  replaceFromSync: (merged: WardrobeSnapshot) => void;
};

const WardrobeContext = createContext<WardrobeValue | null>(null);

export function WardrobeProvider({ children }: { children: ReactNode }) {
  const [state, setRawState] = useState<State>(DEFAULTS);
  // Every edit goes through this: when the list of wardrobe names changes,
  // stamp when, so the list can merge last-write-wins across devices.
  const setState = useCallback((update: State | ((s: State) => State)) => {
    setRawState((s) => {
      const next = typeof update === 'function' ? update(s) : update;
      return next !== s && next.userCategories !== s.userCategories ? { ...next, categoriesUpdatedAt: Date.now() } : next;
    });
  }, []);
  const [loaded, setLoaded] = useState(false);
  const hydrated = useRef(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const [undo, setUndoState] = useState<UndoEntry | null>(null);
  const undoRef = useRef<UndoEntry | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    undoRef.current = null;
    setUndoState(null);
  }, []);

  const pushUndo = useCallback((label: string, action: UndoAction) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    const entry: UndoEntry = { nonce: `${Date.now()}`, label, action };
    undoRef.current = entry;
    setUndoState(entry);
    undoTimer.current = setTimeout(() => {
      if (undoRef.current?.nonce === entry.nonce) clearUndo();
    }, UNDO_MS);
  }, [clearUndo]);

  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  useEffect(() => {
    let alive = true;
    const settle = () => {
      hydrated.current = true;
      setLoaded(true);
    };
    loadPersisted(store)
      .then((r) => {
        if (!alive) return;
        setRawState(r.value);
        settle();
      })
      .catch(settle);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    void savePersisted(store, state);
  }, [state]);

  useEffect(() => {
    registerRecovery(store.key, async () => {
      await clearPersisted(store);
      setState(DEFAULTS);
      clearUndo();
      hydrated.current = true;
    });
  }, [clearUndo, setState]);

  // Let the catalogue repository resolve saved items by id — so a wardrobe piece
  // still opens from a deep link / reload even if it has left the browse feed.
  useEffect(() => registerProductSource((id) => state.items.find((it) => it.id === id)), [state.items]);

  // Resolved once per app run; mutations fall back to a fresh id for the rare
  // tap that lands before the on-disk id has loaded (see `constants/deviceId`).
  const deviceIdRef = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    getDeviceId().then((id) => {
      if (alive) deviceIdRef.current = id;
    });
    return () => {
      alive = false;
    };
  }, []);
  const deviceId = () => deviceIdRef.current ?? getDeviceIdSync();

  const toggle = useCallback((product: Product, category?: string) => {
    if (!stateRef.current.items.some((it) => it.id === product.id)) track('save', { shop: product.brand });
    setState((s) => {
      const existing = s.items.find((it) => it.id === product.id);
      if (existing) return tombstone(s, existing, deviceId());
      // No wardrobe picked → saved but not sorted ("Unsorted"). Shroo never
      // makes up wardrobes; shoppers create and name their own.
      const { wardrobes, userCategories } = category ? withWardrobe(s, [], category) : { wardrobes: [], userCategories: s.userCategories };
      const now = Date.now();
      const { [product.id]: _dropped, ...tombstones } = s.tombstones; // re-adding un-tombstones it
      return {
        ...s,
        userCategories,
        tombstones,
        items: [{ ...product, wardrobes, savedAt: now, rev: 0, updatedAt: now, deviceId: deviceId() }, ...s.items],
      };
    });
  }, [setState]);

  const addTo = useCallback((product: Product, wardrobe: string) => {
    if (!stateRef.current.items.some((it) => it.id === product.id)) track('save', { shop: product.brand });
    setState((s) => {
      const now = Date.now();
      const existing = s.items.find((it) => it.id === product.id);
      if (!existing) {
        const { wardrobes, userCategories } = withWardrobe(s, [], wardrobe);
        const { [product.id]: _dropped, ...tombstones } = s.tombstones;
        return {
          ...s,
          userCategories,
          tombstones,
          items: [{ ...product, wardrobes, savedAt: now, rev: 0, updatedAt: now, deviceId: deviceId() }, ...s.items],
        };
      }
      const { wardrobes, userCategories } = withWardrobe(s, existing.wardrobes, wardrobe);
      // A size picked since it was first saved is kept — "buy all" needs it.
      const size = product.size ?? existing.size;
      if (wardrobes === existing.wardrobes && size === existing.size) return s;
      return {
        ...s,
        userCategories,
        items: s.items.map((it) =>
          it.id === product.id ? { ...it, wardrobes, size, rev: it.rev + 1, updatedAt: now, deviceId: deviceId() } : it,
        ),
      };
    });
  }, [setState]);

  const setSize = useCallback((id: string, size: string) => {
    setState((s) => {
      const existing = s.items.find((it) => it.id === id);
      if (!existing || existing.size === size) return s;
      const now = Date.now();
      return {
        ...s,
        items: s.items.map((it) => (it.id === id ? { ...it, size, rev: it.rev + 1, updatedAt: now, deviceId: deviceId() } : it)),
      };
    });
  }, [setState]);

  const takeOut = useCallback((id: string, wardrobe: string, opts?: { dropIfLast?: boolean }) => {
    const item = stateRef.current.items.find((it) => it.id === id);
    if (!item || !item.wardrobes.some((w) => sameCategory(w, wardrobe))) return;
    const rest = item.wardrobes.filter((w) => !sameCategory(w, wardrobe));
    const name = item.wardrobes.find((w) => sameCategory(w, wardrobe))!;
    if (rest.length === 0 && opts?.dropIfLast) {
      setState((s) => tombstone(s, item, deviceId()));
      pushUndo(`removed “${item.title}”`, { kind: 'remove-item', item });
      return;
    }
    const now = Date.now();
    setState((s) => ({
      ...s,
      items: s.items.map((it) => (it.id === id ? { ...it, wardrobes: rest, rev: it.rev + 1, updatedAt: now, deviceId: deviceId() } : it)),
    }));
    if (opts?.dropIfLast) pushUndo(`took “${item.title}” out of ${name.toLowerCase()}`, { kind: 'take-out', id, name });
  }, [pushUndo, setState]);

  const remove = useCallback((id: string) => {
    const item = stateRef.current.items.find((it) => it.id === id);
    if (!item) return;
    setState((s) => tombstone(s, item, deviceId()));
    pushUndo(`removed “${item.title}”`, { kind: 'remove-item', item });
  }, [pushUndo, setState]);

  const addCategory = useCallback((name: string) => {
    const norm = normalizeCategory(name);
    if (!norm || isUnsorted(norm)) return;
    setState((s) => (s.userCategories.some((c) => sameCategory(c, norm)) ? s : { ...s, userCategories: [...s.userCategories, norm] }));
  }, [setState]);

  const renameCategory = useCallback((from: string, to: string) => {
    const target = normalizeCategory(to);
    if (!target || isUnsorted(from) || isUnsorted(target)) return;
    const now = Date.now();
    setState((s) => {
      // Renaming onto an existing wardrobe merges into it; a re-casing just renames.
      const existing = sameCategory(from, target) ? undefined : s.userCategories.find((c) => sameCategory(c, target));
      const finalName = existing ?? target;
      return {
        ...s,
        userCategories: existing
          ? s.userCategories.filter((c) => !sameCategory(c, from))
          : s.userCategories.map((c) => (sameCategory(c, from) ? target : c)),
        items: s.items.map((it) => {
          if (!it.wardrobes.some((w) => sameCategory(w, from))) return it;
          const renamed = it.wardrobes.map((w) => (sameCategory(w, from) ? finalName : w));
          return { ...it, wardrobes: dedupeCategories(renamed), rev: it.rev + 1, updatedAt: now, deviceId: deviceId() };
        }),
      };
    });
  }, [setState]);

  const removeCategory = useCallback((name: string, opts?: { withPieces?: boolean }) => {
    if (isUnsorted(name)) return;
    const affected = stateRef.current.items.filter((it) => it.wardrobes.some((w) => sameCategory(w, name)));
    if (!stateRef.current.userCategories.some((c) => sameCategory(c, name)) && affected.length === 0) return;
    const canonicalFrom = stateRef.current.userCategories.find((c) => sameCategory(c, name)) ?? normalizeCategory(name);
    const now = Date.now();
    const only = affected.filter((it) => it.wardrobes.length === 1);
    const dropped = opts?.withPieces ? only : [];
    setState((s) => {
      let next: State = {
        ...s,
        items: s.items.map((it) =>
          it.wardrobes.some((w) => sameCategory(w, name))
            ? { ...it, wardrobes: it.wardrobes.filter((w) => !sameCategory(w, name)), rev: it.rev + 1, updatedAt: now, deviceId: deviceId() }
            : it,
        ),
        userCategories: s.userCategories.filter((c) => !sameCategory(c, name)),
      };
      for (const it of dropped) next = tombstone(next, it, deviceId());
      return next;
    });
    // Pieces only in this wardrobe stay saved, in Unsorted (unless bought); the rest stay in their other wardrobes.
    pushUndo(
      dropped.length
        ? `deleted “${canonicalFrom}” and its ${dropped.length} ${dropped.length === 1 ? 'piece' : 'pieces'}`
        : only.length
          ? `deleted “${canonicalFrom}” — ${only.length} moved to Unsorted`
          : `deleted “${canonicalFrom}”`,
      { kind: 'remove-category', name: canonicalFrom, itemIds: affected.map((it) => it.id), dropped },
    );
  }, [pushUndo, setState]);

  const undoLast = useCallback(() => {
    const entry = undoRef.current;
    if (!entry) return;
    const a = entry.action;
    const now = Date.now();
    if (a.kind === 'remove-item') {
      setState((s) => {
        if (s.items.some((it) => it.id === a.item.id)) return s;
        const { [a.item.id]: _dropped, ...tombstones } = s.tombstones;
        const restored = { ...a.item, rev: a.item.rev + 1, updatedAt: now, deviceId: deviceId() };
        return { ...s, tombstones, items: [restored, ...s.items] };
      });
    } else {
      const ids = new Set(a.kind === 'take-out' ? [a.id] : a.itemIds);
      const dropped = a.kind === 'remove-category' ? a.dropped : [];
      setState((before) => {
        // Bring back any pieces deleted along with a bought wardrobe first.
        let s = before;
        for (const item of dropped) {
          if (s.items.some((it) => it.id === item.id)) continue;
          const { [item.id]: _gone, ...tombstones } = s.tombstones;
          s = { ...s, tombstones, items: [{ ...item, rev: item.rev + 2, updatedAt: now, deviceId: deviceId() }, ...s.items] };
        }
        return {
          ...s,
          userCategories: s.userCategories.some((c) => sameCategory(c, a.name)) ? s.userCategories : [...s.userCategories, a.name],
          items: s.items.map((it) =>
            ids.has(it.id) && !it.wardrobes.some((w) => sameCategory(w, a.name))
              ? { ...it, wardrobes: [...it.wardrobes, a.name], rev: it.rev + 1, updatedAt: now, deviceId: deviceId() }
              : it,
          ),
        };
      });
    }
    clearUndo();
  }, [clearUndo, setState]);

  const syncSnapshot = useCallback(() => stateRef.current, []);
  // Straight to the raw setter: a merged list keeps the merged timestamp.
  const replaceFromSync = useCallback((merged: WardrobeSnapshot) => setRawState(merged), []);

  const value = useMemo<WardrobeValue>(() => {
    const { items, userCategories } = state;
    const inWardrobe = (it: WardrobeItem, name: string) =>
      isUnsorted(name) ? it.wardrobes.length === 0 : it.wardrobes.some((w) => sameCategory(w, name));
    const hasUnsorted = items.some((it) => it.wardrobes.length === 0);
    const savedIds = new Set(items.map((it) => it.id));
    const itemsIn = (category: string) => items.filter((it) => inWardrobe(it, category));
    return {
      items,
      categories: [...(hasUnsorted || userCategories.length === 0 ? [UNSORTED] : []), ...userCategories],
      allCategories: [UNSORTED, ...userCategories],
      loaded,
      savedIds,
      isSaved: (id) => savedIds.has(id),
      categoryExists: (name) => userCategories.some((c) => sameCategory(c, name)),
      isIn: (id, wardrobe) => items.some((it) => it.id === id && inWardrobe(it, wardrobe)),
      toggle,
      addTo,
      setSize,
      takeOut,
      remove,
      addCategory,
      renameCategory,
      removeCategory,
      itemsIn,
      categoryTotal: (category) => wardrobeTotal(itemsIn(category)),
      total: wardrobeTotal(items),
      pendingUndo: undo ? { nonce: undo.nonce, label: undo.label } : null,
      undoLast,
      clearUndo,
      syncSnapshot,
      replaceFromSync,
    };
  }, [state, loaded, undo, toggle, addTo, setSize, takeOut, remove, addCategory, renameCategory, removeCategory, undoLast, clearUndo, syncSnapshot, replaceFromSync]);

  return <WardrobeContext.Provider value={value}>{children}</WardrobeContext.Provider>;
}

export function useWardrobe(): WardrobeValue {
  const ctx = useContext(WardrobeContext);
  if (!ctx) throw new Error('useWardrobe must be used within WardrobeProvider');
  return ctx;
}
