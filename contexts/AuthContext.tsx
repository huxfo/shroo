import * as SecureStore from 'expo-secure-store';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { createAuthApi, type AuthApi, type AuthResult } from '@/constants/authApi';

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
 * Sign-in is Shroo's own (`functions/_lib/auth.ts`): an emailed code, no
 * outside sign-in company. `AccountProvider` asks the site who's signed in
 * (and whether sign-in is switched on at all) when the app opens.
 * `LocalOnlyAccountProvider` makes no calls at all; export/erase still work.
 */

export type AccountStatus = 'loading' | 'anonymous' | 'authenticated';

export type AccountValue = {
  status: AccountStatus;
  /** Whether sign-in is switched on (the site says so) — gates sign-in/out/delete UI. */
  configured: boolean;
  userId: string | null;
  email: string | null;
  /** Whether this device's wardrobes are in step with the account ('off' when signed out). */
  wardrobeSync: WardrobeSyncStatus;
  /**
   * The first step: a new email signs straight in (`signedIn: true`); an email
   * that already has a profile gets a code, entered with `verifyCode`.
   */
  start: (email: string) => Promise<{ ok: true; signedIn: boolean } | { ok: false; error: string }>;
  /** Emails a 6-digit code (the same code makes a profile if the address is new). */
  sendCode: (email: string) => Promise<AuthResult>;
  /** Checks the code and signs this device in. */
  verifyCode: (email: string, code: string) => Promise<AuthResult>;
  /** Saves wardrobes to the account, then clears them from this device (they come back on sign-in). */
  signOut: () => Promise<void>;
  /** Deletes the profile and its saved wardrobes. Local data is untouched unless `eraseLocalToo`. */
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

/** No sign-in at all (tests, or a build that should never call the site). Export/erase still work. */
export function LocalOnlyAccountProvider({ children }: { children: ReactNode }) {
  const { exportData } = useSharedAccountBits();

  const value = useMemo<AccountValue>(
    () => ({
      status: 'anonymous',
      configured: false,
      userId: null,
      email: null,
      wardrobeSync: 'off',
      start: async () => ({ ok: false, error: 'sign-in isn’t switched on.' }),
      sendCode: async () => ({ ok: false, error: 'sign-in isn’t switched on.' }),
      verifyCode: async () => ({ ok: false, error: 'sign-in isn’t switched on.' }),
      signOut: async () => {},
      deleteAccount: async () => ({ ok: false, error: 'account sign-in isn’t configured in this build' }),
      exportData,
      eraseLocalData,
    }),
    [exportData],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

const TOKEN_KEY = 'shroo.session';

/** The phone app keeps its session token in the device's secure storage; the website uses a cookie instead. */
export const tokenStore = {
  get: async (): Promise<string | null> => (Platform.OS === 'web' ? null : SecureStore.getItemAsync(TOKEN_KEY).catch(() => null)),
  set: async (token: string | null): Promise<void> => {
    if (Platform.OS === 'web') return;
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  },
};

/** Shroo's own sign-in. `api` is swappable for tests. */
export function AccountProvider({ children, api: given }: { children: ReactNode; api?: AuthApi }) {
  const { wardrobe, exportData } = useSharedAccountBits();
  const api = useMemo(() => given ?? createAuthApi(tokenStore.get), [given]);
  const provider = useMemo(() => createAccountProvider(tokenStore.get), []);

  const [loaded, setLoaded] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    api
      .me()
      .then((me) => {
        if (!alive.current) return;
        setConfigured(me.configured);
        setUser(me.user);
      })
      .catch((e) => reportError(e, { scope: 'auth', detail: { op: 'me' } }))
      .finally(() => alive.current && setLoaded(true));
    return () => {
      alive.current = false;
    };
  }, [api]);

  const activeUser = user?.id ?? null;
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

  const sendCode = useCallback((email: string) => api.sendCode(email), [api]);

  const start = useCallback(
    async (email: string): Promise<{ ok: true; signedIn: boolean } | { ok: false; error: string }> => {
      const r = await api.start(email);
      if (!r.ok) return r;
      if (!r.signedIn) return { ok: true, signedIn: false };
      if (r.token) await tokenStore.set(r.token);
      setUser(r.user);
      return { ok: true, signedIn: true };
    },
    [api],
  );

  const verifyCode = useCallback(
    async (email: string, code: string): Promise<AuthResult> => {
      const r = await api.verifyCode(email, code);
      if (!r.ok) return r;
      if (r.token) await tokenStore.set(r.token);
      setUser(r.user);
      return { ok: true };
    },
    [api],
  );

  const signOut = useCallback(async () => {
    // Save anything not yet saved, then take this account's wardrobes off the
    // device: they're kept in the account, and the next person on this
    // device shouldn't see them. If the last save failed, keep them here.
    const saved = await sync.syncNow();
    setUser(null);
    try {
      await api.signOut();
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'signOut' } });
    }
    await tokenStore.set(null);
    if (saved) wardrobe.replaceFromSync(EMPTY_WARDROBE);
  }, [api, sync, wardrobe]);

  const deleteAccount = useCallback(
    async (opts?: { eraseLocalToo?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      if (!activeUser) return { ok: false, error: 'not signed in' };
      try {
        await api.deleteAccount();
      } catch (e) {
        reportError(e, { scope: 'auth', detail: { op: 'deleteAccount' } });
        return { ok: false, error: 'couldn’t delete your account — please try again' };
      }
      setUser(null);
      await tokenStore.set(null);
      if (opts?.eraseLocalToo) await eraseLocalData();
      return { ok: true };
    },
    [api, activeUser],
  );

  const value = useMemo<AccountValue>(() => {
    const status: AccountStatus = !loaded ? 'loading' : activeUser ? 'authenticated' : 'anonymous';
    return {
      status,
      configured,
      userId: activeUser,
      email: user?.email ?? null,
      wardrobeSync: activeUser ? sync.status : 'off',
      start,
      sendCode,
      verifyCode,
      signOut,
      deleteAccount,
      exportData,
      eraseLocalData,
    };
  }, [loaded, configured, activeUser, user, sync.status, start, sendCode, verifyCode, signOut, deleteAccount, exportData]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used within AccountProvider or LocalOnlyAccountProvider');
  return ctx;
}
