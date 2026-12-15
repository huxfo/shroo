import { useAuth as useClerkAuth, useUser as useClerkUser } from '@clerk/expo';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { reportError } from '@/constants/errorReporting';
import { forgetCountCookie } from '@/constants/analytics';
import { resetCountConsent } from '@/constants/consent';
import { storageHealthSnapshot } from '@/constants/storage';
import { createAccountProvider, localOnlyProvider, setSyncProvider } from '@/constants/sync';
import { useProfile } from '@/contexts/ProfileContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { EMPTY_WARDROBE, useWardrobe } from '@/contexts/WardrobeContext';
import { useWardrobeSync, type WardrobeSyncStatus } from '@/hooks/useWardrobeSync';

/**
 * The account layer. See `constants/sync/README.md` for the full design.
 * Signed in, the shopper's wardrobes are kept in their account (and merged
 * with whatever this device saved before signing in) by `useWardrobeSync`;
 * everything else (sizes, search history, profile) stays on the device.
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
  /** Whether this device's wardrobes are in step with the account ('off' when signed out). */
  wardrobeSync: WardrobeSyncStatus;
  /** Saves wardrobes to the account, then clears them from this device (they come back on sign-in). */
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

/** Every local store wiped back to defaults — via each store's own registered recovery reset. */
async function eraseLocalData(): Promise<void> {
  await Promise.all(storageHealthSnapshot().map((h) => h.reset?.()));
  // The counting cookie goes too, and the banner asks again next time.
  forgetCountCookie();
  resetCountConsent();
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
      wardrobeSync: 'off',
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
  const { isLoaded, isSignedIn, userId, getToken, signOut: clerkSignOut } = useClerkAuth();
  const { user } = useClerkUser();
  const { wardrobe, exportData } = useSharedAccountBits();

  // Signing out: stop syncing the moment it starts, and say "signed out"
  // straight away, even if Clerk takes a moment to catch up. Cleared once
  // Clerk reports nobody signed in (or after a few seconds regardless).
  const [signingOut, setSigningOut] = useState(false);
  if (signingOut && !isSignedIn) setSigningOut(false); // Clerk caught up
  useEffect(() => {
    if (!signingOut) return;
    const t = setTimeout(() => setSigningOut(false), 8_000);
    return () => clearTimeout(t);
  }, [signingOut]);

  // Clerk's getToken is stable for the life of the app (a useCallback on the Clerk instance).
  const provider = useMemo(() => createAccountProvider(() => getToken()), [getToken]);
  const activeUser = isLoaded && isSignedIn && userId && !signingOut ? userId : null;
  useEffect(() => {
    setSyncProvider(activeUser ? provider : localOnlyProvider);
  }, [activeUser, provider]);

  const sync = useWardrobeSync({
    provider: activeUser ? provider : null,
    userId: activeUser,
    local: wardrobe.syncSnapshot,
    apply: wardrobe.replaceFromSync,
    changeSignal: wardrobe,
  });

  const signOut = useCallback(async () => {
    // Save anything not yet saved, then take this account's wardrobes off the
    // device: they're kept in the account, and the next person on this
    // device shouldn't see them. If the last save failed, keep them here.
    const saved = await sync.syncNow();
    setSigningOut(true);
    try {
      await clerkSignOut();
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'signOut' } });
    }
    if (saved) wardrobe.replaceFromSync(EMPTY_WARDROBE);
  }, [clerkSignOut, sync, wardrobe]);

  const deleteAccount = useCallback(
    async (opts?: { eraseLocalToo?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !userId) return { ok: false, error: 'not signed in' };
      try {
        await provider.deleteAccountData(userId);
        setSigningOut(true);
        await user.delete();
      } catch (e) {
        setSigningOut(false);
        reportError(e, { scope: 'auth', detail: { op: 'deleteAccount' } });
        return { ok: false, error: 'couldn’t delete your account — please try again' };
      }
      if (opts?.eraseLocalToo) await eraseLocalData();
      return { ok: true };
    },
    [user, userId, provider],
  );

  const value = useMemo<AccountValue>(() => {
    const status: AccountStatus = !isLoaded ? 'loading' : activeUser ? 'authenticated' : 'anonymous';
    return {
      status,
      configured: true,
      userId: activeUser,
      email: activeUser ? (user?.primaryEmailAddress?.emailAddress ?? null) : null,
      wardrobeSync: activeUser ? sync.status : 'off',
      signOut,
      deleteAccount,
      exportData,
      eraseLocalData,
    };
  }, [isLoaded, activeUser, user, sync.status, signOut, deleteAccount, exportData]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used within LocalOnlyAccountProvider or ClerkAccountProvider');
  return ctx;
}
