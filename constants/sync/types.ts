/**
 * The sync-ready data model. Every persisted store in Shroo is shaped so it can
 * be merged with a server copy — whether or not a server actually exists yet.
 *
 * See `README.md` in this folder for the full design (merge strategy, first
 * login, sign-out, deletion, export).
 *
 * There is exactly one link state for the whole app, not one per store: a
 * device is either anonymous or linked to one account (`AuthContext` owns
 * that flag). There's no scenario in Shroo where the wardrobe is synced but
 * the profile isn't, so per-store ownership would just be unused generality.
 */

/**
 * Per-record metadata every syncable item carries. `rev` is a local edit
 * counter (bumped on every mutation to that record); `updatedAt` is a client
 * timestamp used to break ties between two copies of the same record.
 * `deletedAt` makes a delete mergeable — an outright-removed row can't be
 * compared against a later edit made elsewhere, a tombstone can.
 */
export type RecordMeta = {
  rev: number;
  updatedAt: number;
  deviceId: string;
  deletedAt?: number;
};

export type Synced<T> = T & RecordMeta;

/** A collection store: a map of id → synced record, so merges are per-item. */
export type SyncedCollection<T> = Record<string, Synced<T>>;

// -------------------------------------------------------------------------
//  Provider boundary — mirrors `constants/catalog`'s CatalogProvider shape.
// -------------------------------------------------------------------------

export type SyncStatus = 'local-only' | 'linked';

export type SyncInfo = {
  id: string;
  status: SyncStatus;
  label: string;
  /** One sentence on what syncing does and doesn't do right now — for UI copy. */
  disclaimer: string;
};

/** One store's server-side snapshot, or `null` if the account has never synced it. */
export type RemoteSnapshot<T> = { rev: number; updatedAt: number; data: T } | null;

/**
 * What a sync backend must implement. Every method is scoped to one store by
 * `storeKey` (e.g. `'shroo.wardrobe'`) so one provider instance serves every
 * store the app has. Methods are async (unlike the catalog boundary) because a
 * real backend genuinely has to hit the network — callers must treat every
 * call as fallible and never let it block local reads/writes.
 */
export type SyncProvider = {
  readonly info: SyncInfo;

  /** Pull the account's current copy of a store, or `null` if it has none yet. */
  pull<T>(storeKey: string, userId: string): Promise<RemoteSnapshot<T>>;

  /** Push a merged copy up. Returns the revision the server now has. */
  push<T>(
    storeKey: string,
    userId: string,
    snapshot: { rev: number; updatedAt: number; data: T },
  ): Promise<{ rev: number }>;

  /** Permanently delete everything synced for this account (right-to-erasure). */
  deleteAccountData(userId: string): Promise<void>;
};
