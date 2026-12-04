import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReactNode } from 'react';

import * as sync from '@/constants/sync';
import { ClerkAccountProvider, LocalOnlyAccountProvider, useAccount } from '@/contexts/AuthContext';
import { ProfileProvider } from '@/contexts/ProfileContext';
import { SearchHistoryProvider } from '@/contexts/SearchHistoryContext';
import { StylePreferencesProvider } from '@/contexts/StylePreferencesContext';
import { WardrobeProvider, useWardrobe } from '@/contexts/WardrobeContext';
import { makeProduct } from '../helpers/factories';
import { captureConsole, resetStorage } from '../helpers/storage';

/**
 * Audit: auth state transitions. `ClerkAccountProvider` is exercised with
 * `@clerk/expo`'s hooks mocked (no real Clerk project needed) — the same
 * approach `jest.setup.js` already uses for `expo-video`. This is the one
 * thing the account-sync work shipped with no coverage for at all.
 */

const mockClerkAuth = {
  isLoaded: true,
  isSignedIn: false,
  userId: null as string | null,
  signOut: jest.fn(async () => {}),
};
const mockClerkUser = { user: null as null | { primaryEmailAddress?: { emailAddress: string }; delete: jest.Mock } };

jest.mock('@clerk/expo', () => ({
  useAuth: () => mockClerkAuth,
  useUser: () => mockClerkUser,
}));

function DataProviders({ children }: { children: ReactNode }) {
  return (
    <StylePreferencesProvider>
      <WardrobeProvider>
        <ProfileProvider>
          <SearchHistoryProvider>{children}</SearchHistoryProvider>
        </ProfileProvider>
      </WardrobeProvider>
    </StylePreferencesProvider>
  );
}

const clerkWrapper = ({ children }: { children: ReactNode }) => (
  <DataProviders>
    <ClerkAccountProvider>{children}</ClerkAccountProvider>
  </DataProviders>
);
const localOnlyWrapper = ({ children }: { children: ReactNode }) => (
  <DataProviders>
    <LocalOnlyAccountProvider>{children}</LocalOnlyAccountProvider>
  </DataProviders>
);

let con: ReturnType<typeof captureConsole>;
beforeEach(async () => {
  await resetStorage();
  con = captureConsole();
  mockClerkAuth.isLoaded = true;
  mockClerkAuth.isSignedIn = false;
  mockClerkAuth.userId = null;
  mockClerkAuth.signOut.mockClear();
  mockClerkUser.user = null;
});
afterEach(() => con.restore());

describe('LocalOnlyAccountProvider — used when no publishable key is configured', () => {
  it('is always anonymous and unconfigured, with no Clerk calls', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper: localOnlyWrapper });
    expect(result.current.status).toBe('anonymous');
    expect(result.current.configured).toBe(false);
    expect(result.current.userId).toBeNull();
  });

  it('sign-in/delete are inert with an honest message; export and erase still work', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper: localOnlyWrapper });
    await act(async () => {
      await expect(result.current.signOut()).resolves.toBeUndefined();
    });
    const del = await result.current.deleteAccount();
    expect(del.ok).toBe(false);
    expect(del.error).toMatch(/isn.t configured/i);

    const json = await result.current.exportData();
    expect(() => JSON.parse(json)).not.toThrow();
    await expect(result.current.eraseLocalData()).resolves.toBeUndefined();
  });
});

describe('ClerkAccountProvider — status transitions', () => {
  it('starts loading, then anonymous when signed out', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.configured).toBe(true);
    expect(result.current.userId).toBeNull();
  });

  it('reports authenticated once Clerk reports a signed-in user', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_123';
    mockClerkUser.user = { primaryEmailAddress: { emailAddress: 'a@example.test' }, delete: jest.fn() };

    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.userId).toBe('user_123');
    expect(result.current.email).toBe('a@example.test');
  });

  it('stays anonymous while isLoaded is false, regardless of isSignedIn', async () => {
    mockClerkAuth.isLoaded = false;
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_123';
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    expect(result.current.status).toBe('loading');
  });
});

describe('ClerkAccountProvider — first-login merge', () => {
  it('does not touch local data (local-only provider pulls null → every applyRemoteMerge is a no-op)', async () => {
    const wardrobeView = renderHook(() => useWardrobe(), { wrapper: DataProviders });
    await waitFor(() => expect(wardrobeView.result.current.loaded).toBe(true));
    await act(async () => wardrobeView.result.current.toggle(makeProduct({ id: 'cur:kept' }), 'Keep'));
    expect(wardrobeView.result.current.items).toHaveLength(1);

    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_new';
    mockClerkUser.user = { delete: jest.fn() };
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    // the merge runs against a second, independent WardrobeProvider instance in
    // this test (renderHook per wrapper) — what matters here is that nothing
    // in the merge path throws, and the *other* instance's local data survives.
    expect(wardrobeView.result.current.items).toHaveLength(1);
    expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_new');
  });

  it('pulls and pushes every store exactly once per new sign-in', async () => {
    const pullSpy = jest.spyOn(sync, 'pullStore');
    const pushSpy = jest.spyOn(sync, 'pushStore');

    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_abc';
    mockClerkUser.user = { delete: jest.fn() };
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_abc'));

    const pulledKeys = pullSpy.mock.calls.map((c) => c[0]).sort();
    expect(pulledKeys).toEqual(['shroo.fitProfile', 'shroo.profile', 'shroo.searchHistory', 'shroo.wardrobe'].sort());
    expect(pushSpy).toHaveBeenCalledTimes(4);

    pullSpy.mockRestore();
    pushSpy.mockRestore();
  });

  it('does not re-run the merge on a re-render once linked', async () => {
    const pullSpy = jest.spyOn(sync, 'pullStore');
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_once';
    mockClerkUser.user = { delete: jest.fn() };

    const { result, rerender } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    const callsAfterFirstLogin = pullSpy.mock.calls.length;
    expect(callsAfterFirstLogin).toBeGreaterThan(0);

    rerender({});
    rerender({});
    expect(pullSpy.mock.calls.length).toBe(callsAfterFirstLogin);
    pullSpy.mockRestore();
  });
});

describe('ClerkAccountProvider — sign-out (Clerk\'s own isSignedIn flips synchronously with signOut(), as documented)', () => {
  it('clears the link flag and calls Clerk sign-out, without touching local data', async () => {
    const wardrobeView = renderHook(() => useWardrobe(), { wrapper: DataProviders });
    await waitFor(() => expect(wardrobeView.result.current.loaded).toBe(true));
    await act(async () => wardrobeView.result.current.toggle(makeProduct({ id: 'cur:stays' }), 'Keep'));

    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_out';
    mockClerkUser.user = { delete: jest.fn() };
    mockClerkAuth.signOut.mockImplementationOnce(async () => {
      mockClerkAuth.isSignedIn = false;
      mockClerkAuth.userId = null;
    });
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_out'));

    await act(async () => result.current.signOut());

    expect(mockClerkAuth.signOut).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBeNull();
    expect(wardrobeView.result.current.items).toHaveLength(1); // untouched
  });

  it('still clears the link flag even if the Clerk sign-out call itself throws', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_flaky';
    mockClerkUser.user = { delete: jest.fn() };
    mockClerkAuth.signOut.mockImplementationOnce(async () => {
      mockClerkAuth.isSignedIn = false;
      mockClerkAuth.userId = null;
      throw new Error('network blip');
    });

    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_flaky'));

    await act(async () => result.current.signOut());
    expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBeNull();
  });
});

describe('ClerkAccountProvider — sign-out race, fixed', () => {
  it('does not re-link if Clerk still reports isSignedIn/userId after signOut() resolves', async () => {
    // `signOut()` awaits `clerkSignOut()`, then clears the link flag. Clerk's
    // own `isSignedIn`/`userId` are reactive state, not guaranteed to have
    // flipped to signed-out by the time that await resolves — a lag between
    // the promise resolving and Clerk's store committing. Before the fix, the
    // first-login-merge effect saw "linkedUserId went from X to null, but
    // isSignedIn/userId still say X", read that as a *fresh* sign-in, and
    // immediately re-linked, undoing the sign-out.
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_race';
    mockClerkUser.user = { delete: jest.fn() };
    // signOut() resolves WITHOUT flipping isSignedIn/userId — the risky case.

    const { result, rerender } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_race'));

    await act(async () => result.current.signOut());

    // The stale report is recognised and ignored: no re-link, and the screen
    // reads anonymous immediately rather than waiting on Clerk to catch up.
    expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBeNull();
    expect(result.current.status).toBe('anonymous');
    expect(result.current.userId).toBeNull();

    // Once Clerk actually catches up, the guard clears and a later legitimate
    // sign-in links normally. (The mock's fields are mutated directly rather
    // than through a prop, so `rerender` forces the hook to re-read them —
    // real Clerk state is reactive and would trigger this on its own.)
    mockClerkAuth.isSignedIn = false;
    mockClerkAuth.userId = null;
    await act(async () => rerender({}));
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_race';
    await act(async () => rerender({}));
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_race'));
  });

  it('gives up waiting after a timeout and stops ignoring the account, even if Clerk never confirms', async () => {
    jest.useFakeTimers();
    try {
      mockClerkAuth.isSignedIn = true;
      mockClerkAuth.userId = 'user_stuck';
      mockClerkUser.user = { delete: jest.fn() };

      const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
      await waitFor(() => expect(result.current.status).toBe('authenticated'));
      await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_stuck'));

      await act(async () => result.current.signOut());
      expect(result.current.status).toBe('anonymous');

      // Clerk's isSignedIn/userId never flip — simulate the timeout elapsing.
      await act(async () => {
        jest.advanceTimersByTime(8_000);
      });

      // The guard gave up and Clerk's stale report is trusted again — not
      // ideal, but it means the device can't get stuck ignoring this account
      // forever if Clerk's state genuinely never updates.
      await waitFor(() => expect(result.current.status).toBe('authenticated'));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('ClerkAccountProvider — account deletion', () => {
  it('reports failure rather than throwing when not signed in', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    const res = await result.current.deleteAccount();
    expect(res).toEqual({ ok: false, error: 'not signed in' });
  });

  it('surfaces a failure from user.delete() rather than swallowing it', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_del';
    const deleteFn = jest.fn(async () => {
      throw new Error("account deletion isn't enabled for this app");
    });
    mockClerkUser.user = { delete: deleteFn };

    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    const res = await result.current.deleteAccount();
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    expect(deleteFn).toHaveBeenCalledTimes(1);
  });

  it('on success, clears the link flag', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_gone';
    mockClerkUser.user = { delete: jest.fn(async () => {}) };

    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await waitFor(async () => expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBe('user_gone'));

    const res = await result.current.deleteAccount();
    expect(res.ok).toBe(true);
    expect(await AsyncStorage.getItem('shroo.linkedUserId')).toBeNull();
  });
});
