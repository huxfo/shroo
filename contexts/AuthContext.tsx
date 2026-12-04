import { useAuth as useClerkAuth, useUser as useClerkUser } from '@clerk/expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { reportError } from '@/constants/errorReporting';
import { storageHealthSnapshot } from '@/constants/storage';
import { deleteAccountSyncData, pullStore, pushStore } from '@/constants/sync';
import { useProfile } from '@/contexts/ProfileContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useWardrobe } from '@/contexts/WardrobeContext';

/**
 * The account layer. See `constants/sync/README.md` for the full design —
 * this context is the orchestrator: it watches Clerk's session state and
 * drives first-login merge / sign-out / deletion / export, but it never
 * implements a merge itself. Each store's own `applyRemoteMerge` (Wardrobe,
 * StylePreferences, Profile, SearchHistory) owns that.
 *
 * Two implementations share one shape (`AccountValue`) so the rest of the app
 * never has to check whether Clerk is configured:
 *   - `ClerkAccountProvider` — real, used when a publishable key is present.
 *   - `LocalOnlyAccountProvider` — no Clerk calls at all (used when it isn't
 *     configured for this build). Export/erase still work — they're local
 *     features that don't need an account.
 */

export type AccountStatus = 'loading' | 'anonymous' | 'authenticated';

export type AccountValue = {
  status: AccountStatus;
  /** Whether Clerk is wired up in this build at all — gates sign-in/out/delete UI. */
  configured: boolean;
  userId: string | null;
  email: string | null;
  /** Never deletes local data — see README "sign-out". */
  signOut: () => Promise<void>;
  /**
   * Deletes the Clerk sign-in identity, and asks the active sync provider to
   * erase whatever it holds for this account (today: nothing — see
   * `constants/sync/README.md`). Local data is untouched unless `eraseLocalToo`.
   */
  deleteAccount: (opts?: { eraseLocalToo?: boolean }) => Promise<{ ok: boolean; error?: string }>;
  /** A JSON document of everything local, for the user to save/share. Works with no account. */
  exportData: () => Promise<string>;
  /** Wipes every local store back to its defaults. Used standalone or as part of account deletion. */
  eraseLocalData: () => Promise<void>;
};

const AccountContext = createContext<AccountValue | null>(null);

const LINK_KEY = 'shroo.linkedUserId';

/** Every local store wiped back to defaults — via each store's own registered recovery reset. */
async function eraseLocalData(): Promise<void> {
  await Promise.all(storageHealthSnapshot().map((h) => h.reset?.()));
}

function useSharedAccountBits() {
  const wardrobe = useWardrobe();
  const fit = useStylePreferences();
  const profile = useProfile();
  const searchHistory = useSearchHistory();

  const exportData = useCallback(async (): Promise<string> => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        wardrobe: { items: wardrobe.items, categories: wardrobe.allCategories },
        fitProfile: {
          selected: fit.selected,
          height: fit.height,
          build: fit.build,
          sizeTop: fit.sizeTop,
          sizeBottom: fit.sizeBottom,
          notes: fit.notes,
          measurements: fit.measurements,
        },
        profile: profile.profile,
        posts: profile.posts,
        searchHistory: searchHistory.entries.map((e) => ({ query: e.query, descriptors: e.descriptors, at: e.updatedAt })),
      },
      null,
      2,
    );
  }, [wardrobe, fit, profile, searchHistory]);

  return { wardrobe, fit, profile, searchHistory, exportData };
}

/** Used when there is no Clerk publishable key for this build. Export/erase still work. */
export function LocalOnlyAccountProvider({ children }: { children: ReactNode }) {
  const { exportData } = useSharedAccountBits();

  const value = useMemo<AccountValue>(
    () => ({
      status: 'anonymous',
      configured: false,
      userId: null,
      email: null,
      signOut: async () => {},
      deleteAccount: async () => ({ ok: false, error: 'account sign-in isn’t configured in this build' }),
      exportData,
      eraseLocalData,
    }),
    [exportData],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

/** Used when a Clerk publishable key is configured. Must be mounted inside `<ClerkProvider>`. */
export function ClerkAccountProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, signOut: clerkSignOut } = useClerkAuth();
  const { user } = useClerkUser();
  const { wardrobe, fit, profile, searchHistory, exportData } = useSharedAccountBits();

  const [linkedUserId, setLinkedUserId] = useState<string | null | undefined>(undefined); // undefined = not read from disk yet
  useEffect(() => {
    AsyncStorage.getItem(LINK_KEY)
      .then(setLinkedUserId)
      .catch(() => setLinkedUserId(null));
  }, []);

  // Merge-in-progress guard so a re-render mid-merge doesn't fire it twice.
  const mergingRef = useRef(false);

  /**
   * Sign-out race guard.
   *
   * `signOut()` clears the link flag right after `clerkSignOut()` resolves —
   * but Clerk's own `isSignedIn`/`userId` are reactive state, not guaranteed
   * to have committed by then (a lag between the promise resolving and
   * Clerk's store updating). If they haven't, this effect sees
   * `linkedUserId` go to `null` while `isSignedIn`/`userId` still say the old
   * account, reads that as a *fresh* sign-in, and immediately re-links —
   * silently undoing the sign-out and re-triggering a merge.
   *
   * `signingOutFrom` records the userId we just told Clerk to drop. While it
   * matches the userId Clerk is still reporting, that report is treated as
   * stale, not as a new login — both here and in the status computed below —
   * and is cleared the moment Clerk actually catches up (`isSignedIn` turns
   * false, or reports a different user). A short timeout clears it
   * regardless, so a Clerk bug that never flips `isSignedIn` can't leave this
   * device stuck ignoring that account forever.
   */
  const [signingOutFrom, setSigningOutFrom] = useState<string | null>(null);
  const signingOutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clearing the guard once Clerk catches up is "adjusting state while
  // rendering" (https://react.dev/reference/react/useState#storing-information-from-previous-renders),
  // not an effect: it only has to run when `isSignedIn`/`userId` themselves
  // change, which this component is already re-rendering for, so there's
  // nothing to synchronize with an external system — the one thing
  // `useEffect` is actually for. (The timer it was guarding *is* an external
  // system, so that part stays in its own effect below, keyed off the state
  // change this makes rather than reaching for the ref during render.)
  const [prevAuth, setPrevAuth] = useState<{ isSignedIn: boolean; userId: string | null }>({
    isSignedIn: !!isSignedIn,
    userId: userId ?? null,
  });
  if (prevAuth.isSignedIn !== !!isSignedIn || prevAuth.userId !== (userId ?? null)) {
    setPrevAuth({ isSignedIn: !!isSignedIn, userId: userId ?? null });
    if (signingOutFrom && (!isSignedIn || userId !== signingOutFrom)) {
      setSigningOutFrom(null);
    }
  }

  // Whenever the guard clears — Clerk caught up, or the timeout below fired —
  // drop whatever pending timeout is still running. Keyed off `signingOutFrom`
  // itself rather than the render-time check above, so this never has to
  // touch the ref outside an effect.
  useEffect(() => {
    if (signingOutFrom === null && signingOutTimer.current) {
      clearTimeout(signingOutTimer.current);
      signingOutTimer.current = null;
    }
  }, [signingOutFrom]);

  useEffect(() => {
    return () => {
      if (signingOutTimer.current) clearTimeout(signingOutTimer.current);
    };
  }, []);

  // First login: Clerk reports a signed-in userId this device hasn't linked to
  // yet. Merge every store against the account's current copy, then link.
  // With the local-only sync provider `pullStore` always resolves `null`, so
  // this deterministically keeps local state exactly as it is — the real
  // merge path, just with nothing to merge against yet (see README).
  useEffect(() => {
    if (!isLoaded || linkedUserId === undefined) return;
    if (!isSignedIn || !userId) return;
    // A stale report of the account we just signed out of — not a new login.
    if (signingOutFrom && userId === signingOutFrom) return;
    if (linkedUserId === userId) return;
    if (mergingRef.current) return;
    mergingRef.current = true;

    (async () => {
      const [remoteWardrobe, remoteFit, remoteProfile, remoteHistory] = await Promise.all([
        pullStore<Parameters<typeof wardrobe.applyRemoteMerge>[0]>('shroo.wardrobe', userId),
        pullStore<Parameters<typeof fit.applyRemoteMerge>[0]>('shroo.fitProfile', userId),
        pullStore<Parameters<typeof profile.applyRemoteMerge>[0]>('shroo.profile', userId),
        pullStore<Parameters<typeof searchHistory.applyRemoteMerge>[0]>('shroo.searchHistory', userId),
      ]);
      wardrobe.applyRemoteMerge(remoteWardrobe?.data ?? null);
      fit.applyRemoteMerge(remoteFit?.data ?? null);
      profile.applyRemoteMerge(remoteProfile?.data ?? null);
      searchHistory.applyRemoteMerge(remoteHistory?.data ?? null);

      // Push a baseline back up so the account has *something* even the very
      // first time (today: the local-only provider just echoes the rev back
      // and does nothing else). NOTE for a real provider integration: this
      // pushes each store's *live* view — wardrobe/profile tombstones aren't
      // part of the public context API, so a real push needs those contexts
      // to expose them (or to push from inside the context itself, which
      // already has them) rather than reconstructing them here.
      const now = Date.now();
      const fitData = {
        selected: fit.selected,
        height: fit.height,
        build: fit.build,
        sizeTop: fit.sizeTop,
        sizeBottom: fit.sizeBottom,
        notes: fit.notes,
        measurements: fit.measurements,
        rev: fit.rev,
        updatedAt: fit.updatedAt,
        deviceId: fit.deviceId,
      };
      await Promise.all([
        pushStore('shroo.wardrobe', userId, { rev: now, updatedAt: now, data: { items: wardrobe.items, userCategories: wardrobe.allCategories } }),
        pushStore('shroo.fitProfile', userId, { rev: now, updatedAt: now, data: fitData }),
        pushStore('shroo.profile', userId, { rev: now, updatedAt: now, data: { profile: profile.profile, posts: profile.posts } }),
        pushStore('shroo.searchHistory', userId, { rev: now, updatedAt: now, data: {} }),
      ]);

      await AsyncStorage.setItem(LINK_KEY, userId).catch(() => {});
      setLinkedUserId(userId);
      mergingRef.current = false;
    })().catch((e) => {
      mergingRef.current = false;
      reportError(e, { scope: 'auth', detail: { op: 'firstLoginMerge' } });
    });
    // Deliberately only re-runs on the identity/link transition, not on every
    // store update (the merge functions are read once per attempt, not watched).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, userId, linkedUserId, signingOutFrom]);

  /** Clerk never flips `isSignedIn` within this long after we asked it to → give up waiting and stop ignoring the account. */
  const SIGN_OUT_CONFIRM_TIMEOUT_MS = 8_000;

  const signOut = useCallback(async () => {
    // Captured before anything async — `userId` can itself become stale the
    // instant `clerkSignOut()` starts running.
    const leavingUserId = userId;
    if (leavingUserId) {
      setSigningOutFrom(leavingUserId);
      if (signingOutTimer.current) clearTimeout(signingOutTimer.current);
      signingOutTimer.current = setTimeout(() => setSigningOutFrom(null), SIGN_OUT_CONFIRM_TIMEOUT_MS);
    }
    try {
      await clerkSignOut();
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'signOut' } });
    }
    // Sign-out never deletes local data (see README) — just unlink. Everything
    // stays exactly as it is, as "anonymous local state" again; it merges once
    // more on the next sign-in.
    await AsyncStorage.removeItem(LINK_KEY).catch(() => {});
    setLinkedUserId(null);
  }, [clerkSignOut, userId]);

  const deleteAccount = useCallback(
    async (opts?: { eraseLocalToo?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !userId) return { ok: false, error: 'not signed in' };
      try {
        await deleteAccountSyncData(userId);
        await user.delete();
      } catch (e) {
        reportError(e, { scope: 'auth', detail: { op: 'deleteAccount' } });
        return { ok: false, error: 'couldn’t delete your account — please try again' };
      }
      await AsyncStorage.removeItem(LINK_KEY).catch(() => {});
      setLinkedUserId(null);
      if (opts?.eraseLocalToo) await eraseLocalData();
      return { ok: true };
    },
    [user, userId],
  );

  const value = useMemo<AccountValue>(() => {
    // A stale "still signed in as the account we just left" report reads as
    // anonymous immediately — the user tapped sign out, so the screen says so
    // without waiting on Clerk's state to catch up (see `signingOutFrom` above).
    const staleReport = !!signingOutFrom && userId === signingOutFrom;
    const effectivelySignedIn = isSignedIn && !staleReport;
    const status: AccountStatus = !isLoaded || linkedUserId === undefined ? 'loading' : effectivelySignedIn ? 'authenticated' : 'anonymous';
    return {
      status,
      configured: true,
      userId: effectivelySignedIn ? (userId ?? null) : null,
      email: effectivelySignedIn ? (user?.primaryEmailAddress?.emailAddress ?? null) : null,
      signOut,
      deleteAccount,
      exportData,
      eraseLocalData,
    };
  }, [isLoaded, isSignedIn, userId, linkedUserId, signingOutFrom, user, signOut, deleteAccount, exportData]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used within LocalOnlyAccountProvider or ClerkAccountProvider');
  return ctx;
}
