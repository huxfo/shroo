import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getDeviceId, getDeviceIdSync } from '@/constants/deviceId';
import { type Product } from '@/constants/catalog';
import { repairMoney } from '@/constants/money';
import {
  clearPersisted,
  isFiniteNum,
  isNonEmptyStr,
  isRecord,
  isStr,
  loadPersisted,
  registerRecovery,
  savePersisted,
  type StoreConfig,
} from '@/constants/storage';
import { liveRecords, mergeBlobLWW, mergeCollections, toSynced, type Synced, type SyncedCollection } from '@/constants/sync';

/**
 * PERSISTENCE / VISIBILITY AUDIT
 *
 * The whole profile — identity, posts — lives in AsyncStorage on this device
 * and nowhere else. There is no server and no public page; the only way
 * anything leaves the device is the plain-text summary from
 * `buildShareSummary()`. (A "professional" mode — a local preview of a public
 * picks page — used to live here; removed rather than kept half-built. Add it
 * back once public profiles actually sync.)
 *
 * The stored model is already split along the lines account sync needs:
 *   profile    — the editable public identity — whole-blob last-write-wins
 *   posts      — tagged pieces — a collection, merged per-post by id
 * See `constants/sync/README.md` for the merge strategy this implements.
 */

/** The editable public identity. Merges whole-blob, last-write-wins. */
export type PublicProfile = { handle: string; name: string; bio: string };

export type ProfilePostCore = {
  id: string;
  sourceId: string;
  image: string;
  video?: string;
  tileColor: string;
  icon: Product['icon'];
  title: string;
  brand: string;
  /** The price when the pick was added. Absent if none was confirmed. */
  price?: string;
  priceMinor?: number;
  currency?: string;
  productUrl: string;
  storeId: string;
  note: string;
  createdAt: number;
};

/** `rev` / `updatedAt` / `deviceId` are sync metadata (see `constants/sync`) — additive. */
export type ProfilePost = Synced<ProfilePostCore>;

type Stored = {
  profile: Synced<PublicProfile>;
  /** Live posts only. A removed post moves to `postTombstones`, not out of existence. */
  posts: ProfilePost[];
  postTombstones: SyncedCollection<ProfilePostCore>;
};

const DEFAULT_PROFILE_CORE: PublicProfile = { handle: 'you', name: 'you', bio: 'add a line about your style…' };
const DEFAULT_PROFILE: Synced<PublicProfile> = toSynced(DEFAULT_PROFILE_CORE, 'none', 0);
const DEFAULTS: Stored = { profile: DEFAULT_PROFILE, posts: [], postTombstones: {} };

function normHandle(raw: string): string {
  return raw.replace(/^@+/, '').trim() || DEFAULT_PROFILE.handle;
}

/** Keep a post if it's still renderable; repair the fields the UI relies on. */
function repairPost(v: unknown): ProfilePost | null {
  if (!isRecord(v) || !isNonEmptyStr(v.id) || !isNonEmptyStr(v.sourceId) || !isNonEmptyStr(v.image)) return null;
  return {
    ...(v as Record<string, unknown>),
    id: v.id,
    sourceId: v.sourceId,
    image: v.image,
    video: isStr(v.video) ? v.video : undefined,
    tileColor: isStr(v.tileColor) ? v.tileColor : '#25403a',
    icon: (isStr(v.icon) ? v.icon : 'shirt-outline') as Product['icon'],
    title: isStr(v.title) ? v.title : '',
    brand: isStr(v.brand) ? v.brand : 'shop',
    ...repairMoney(v),
    productUrl: isStr(v.productUrl) ? v.productUrl : '',
    storeId: isStr(v.storeId) ? v.storeId : 'shop',
    note: isStr(v.note) ? v.note : '',
    createdAt: isFiniteNum(v.createdAt) ? v.createdAt : Date.now(),
    // Sync metadata — defaulted for data saved before it existed (no schema
    // version bump, same convention as the wardrobe and fit-profile stores).
    rev: isFiniteNum(v.rev) ? v.rev : 0,
    updatedAt: isFiniteNum(v.updatedAt) ? v.updatedAt : (isFiniteNum(v.createdAt) ? v.createdAt : Date.now()),
    deviceId: isNonEmptyStr(v.deviceId) ? v.deviceId : 'legacy',
  } as ProfilePost;
}

/** Repair the post-tombstone map — each entry is a full deleted post + `deletedAt`. */
function repairPostTombstones(v: unknown): SyncedCollection<ProfilePostCore> {
  if (!isRecord(v)) return {};
  const out: SyncedCollection<ProfilePostCore> = {};
  for (const [id, raw] of Object.entries(v)) {
    if (!isRecord(raw) || !isFiniteNum(raw.deletedAt)) continue;
    const post = repairPost(raw);
    if (post && post.id === id) out[id] = { ...post, deletedAt: raw.deletedAt };
  }
  return out;
}

function readProfile(v: unknown): Synced<PublicProfile> {
  const p = isRecord(v) ? v : {};
  return {
    handle: isNonEmptyStr(p.handle) ? normHandle(p.handle) : DEFAULT_PROFILE.handle,
    name: isNonEmptyStr(p.name) ? p.name : DEFAULT_PROFILE.name,
    bio: isStr(p.bio) ? p.bio : DEFAULT_PROFILE.bio,
    rev: isFiniteNum(p.rev) ? p.rev : 0,
    updatedAt: isFiniteNum(p.updatedAt) ? p.updatedAt : Date.now(),
    deviceId: isNonEmptyStr(p.deviceId) ? p.deviceId : 'legacy',
  };
}

/** The pre-v3 shape, kept only so the migration chain below still typechecks. */
type StoredV2 = {
  settings: { mode: 'personal' | 'professional' };
  profile: Synced<PublicProfile>;
  posts: ProfilePost[];
  postTombstones: SyncedCollection<ProfilePostCore>;
};

/** v1 (flat `{ mode, handle, name, bio, posts }`) → v2 (`{ settings, profile, posts }`). */
export function migrateProfileV1toV2(data: unknown): StoredV2 {
  const d = isRecord(data) ? data : {};
  return {
    settings: { mode: d.mode === 'professional' ? 'professional' : 'personal' },
    profile: readProfile(d),
    posts: Array.isArray(d.posts) ? (d.posts as ProfilePost[]) : [],
    postTombstones: {},
  };
}

/** v2 → v3: drops `settings` — the "professional" mode it held was removed outright. */
export function migrateProfileV2toV3(data: unknown): Stored {
  const d = isRecord(data) ? data : {};
  return {
    profile: readProfile(d.profile),
    posts: Array.isArray(d.posts) ? (d.posts as ProfilePost[]) : [],
    postTombstones: repairPostTombstones(d.postTombstones),
  };
}

export function validateProfile(raw: unknown) {
  if (!isRecord(raw)) return null;
  const rawPosts = Array.isArray(raw.posts) ? raw.posts : [];
  const posts = rawPosts.map(repairPost).filter((p): p is ProfilePost => p !== null);
  const postTombstones = repairPostTombstones(raw.postTombstones);
  return {
    data: { profile: readProfile(raw.profile), posts, postTombstones } as Stored,
    clean: posts.length === rawPosts.length,
  };
}

const store: StoreConfig<Stored> = {
  key: 'shroo.profile',
  version: 3,
  label: 'profile',
  defaults: DEFAULTS,
  legacyKey: 'shroo.profile.v1',
  migrations: { 1: migrateProfileV1toV2, 2: migrateProfileV2toV3 },
  validate: validateProfile,
};

// -------------------------------------------------------------------------

export type ProfileVisibility = 'local-only';

type ProfileValue = {
  loaded: boolean;

  /** public identity — local until public profiles sync. Carries sync metadata (rev/updatedAt/deviceId) — see `constants/sync`. */
  profile: Synced<PublicProfile>;
  /**
   * The user's own initial, for a generated monogram. There is no avatar image:
   * the default used to be a stock photo of a stranger's face, picked by hashing
   * the handle, which presented an unrelated real person as the user.
   */
  initial: string;
  updateProfile: (patch: Partial<PublicProfile>) => void;

  /** posts */
  posts: ProfilePost[];
  addPost: (source: Omit<ProfilePostCore, 'id' | 'createdAt' | 'note'>, note: string) => void;
  removePost: (id: string) => void;
  hasPosted: (sourceId: string) => boolean;

  /** analytics — demo only, never real */

  /** where the profile lives right now */
  visibility: ProfileVisibility;
  /** a real public URL — null until profiles sync */
  publicUrl: string | null;

  /** the actual "share": a plain-text summary of the picks + links */
  buildShareSummary: () => string;

  /**
   * Sync-only: merge a server snapshot into local state. `settings` is
   * deliberately not part of the remote shape — it's never synced. See
   * `constants/sync/README.md`.
   */
  applyRemoteMerge: (remote: { profile: Synced<PublicProfile>; posts: ProfilePost[]; postTombstones: SyncedCollection<ProfilePostCore> } | null) => void;
};

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Stored>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const hydrated = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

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

  useEffect(() => {
    let alive = true;
    const settle = () => {
      hydrated.current = true;
      setLoaded(true);
    };
    loadPersisted(store)
      .then((r) => {
        if (!alive) return;
        setState(r.value);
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
      hydrated.current = true;
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<PublicProfile>) => {
    setState((s) => ({
      ...s,
      profile: {
        ...s.profile,
        ...patch,
        ...(patch.handle !== undefined ? { handle: normHandle(patch.handle) } : null),
        rev: s.profile.rev + 1,
        updatedAt: Date.now(),
        deviceId: deviceId(),
      },
    }));
  }, []);

  const addPost = useCallback((source: Omit<ProfilePostCore, 'id' | 'createdAt' | 'note'>, note: string) => {
    setState((s) => {
      if (s.posts.some((p) => p.sourceId === source.sourceId)) return s;
      const now = Date.now();
      const post: ProfilePost = {
        ...source,
        id: `post:${source.sourceId}:${now}`,
        note,
        createdAt: now,
        rev: 0,
        updatedAt: now,
        deviceId: deviceId(),
      };
      return { ...s, posts: [post, ...s.posts] };
    });
  }, []);

  const removePost = useCallback((id: string) => {
    setState((s) => {
      const post = s.posts.find((p) => p.id === id);
      if (!post) return s;
      const now = Date.now();
      return {
        ...s,
        posts: s.posts.filter((p) => p.id !== id),
        postTombstones: { ...s.postTombstones, [id]: { ...post, rev: post.rev + 1, updatedAt: now, deviceId: deviceId(), deletedAt: now } },
      };
    });
  }, []);

  const buildShareSummary = useCallback(() => {
    const { name, bio } = stateRef.current.profile;
    const ps = stateRef.current.posts;
    const lines: string[] = [`${name} — my Shroo picks`, ''];
    if (bio && bio !== DEFAULT_PROFILE.bio) lines.push(bio, '');
    if (ps.length === 0) {
      lines.push('(no pieces added yet)');
    } else {
      for (const p of ps) {
        lines.push(`• ${p.title || 'a piece'} — ${p.brand}${p.price ? ` · ${p.price}` : ''}`);
        if (p.note) lines.push(`  ${p.note}`);
        if (/^https?:\/\//i.test(p.productUrl)) lines.push(`  ${p.productUrl}`);
      }
    }
    lines.push('', 'Shared from the Shroo app — my saved picks, not a public page.');
    return lines.join('\n');
  }, []);

  /**
   * Merge a server snapshot into local state — the one path first login and
   * every later sync go through. `profile` is whole-blob LWW; `posts` merge
   * per-item by id, same tombstone-aware union as the wardrobe.
   */
  const applyRemoteMerge = useCallback(
    (remote: { profile: Synced<PublicProfile>; posts: ProfilePost[]; postTombstones: SyncedCollection<ProfilePostCore> } | null) => {
      if (!remote) return;
      setState((s) => {
        const profileWinner = mergeBlobLWW(
          { data: s.profile, rev: s.profile.rev, updatedAt: s.profile.updatedAt, deviceId: s.profile.deviceId },
          { data: remote.profile, rev: remote.profile.rev, updatedAt: remote.profile.updatedAt, deviceId: remote.profile.deviceId },
        );

        const localAll: SyncedCollection<ProfilePostCore> = { ...s.postTombstones };
        for (const p of s.posts) localAll[p.id] = p;
        const remoteAll: SyncedCollection<ProfilePostCore> = { ...remote.postTombstones };
        for (const p of remote.posts) remoteAll[p.id] = p;
        const merged = mergeCollections(localAll, remoteAll);
        const posts = liveRecords(merged);
        const postTombstones: SyncedCollection<ProfilePostCore> = {};
        for (const [id, r] of Object.entries(merged)) if (r.deletedAt) postTombstones[id] = r;

        return {
          ...s,
          profile: { ...profileWinner.data, rev: profileWinner.rev, updatedAt: profileWinner.updatedAt, deviceId: profileWinner.deviceId },
          posts,
          postTombstones,
        };
      });
    },
    [],
  );

  const value = useMemo<ProfileValue>(() => {
    return {
      loaded,
      profile: state.profile,
      initial: (state.profile.handle || state.profile.name || '?').trim().charAt(0).toUpperCase() || '?',
      updateProfile,
      posts: state.posts,
      addPost,
      removePost,
      hasPosted: (sourceId) => state.posts.some((p) => p.sourceId === sourceId),
      visibility: 'local-only',
      publicUrl: null,
      buildShareSummary,
      applyRemoteMerge,
    };
  }, [state, loaded, updateProfile, addPost, removePost, buildShareSummary, applyRemoteMerge]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider');
  return ctx;
}
