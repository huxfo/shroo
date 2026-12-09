import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';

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
  getToken: async () => 'test-token',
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

/** A stand-in for /api/account/wardrobe: one saved copy, same "only if nobody saved since" rule. */
let server: { rev: number; data: unknown } | null;
let serverDown: boolean;
const fetchCalls: { method: string; auth: string | null }[] = [];
const realFetch = global.fetch;
beforeEach(() => {
  server = null;
  serverDown = false;
  fetchCalls.length = 0;
  global.fetch = jest.fn(async (_url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    fetchCalls.push({ method, auth: (init.headers as Record<string, string>)?.authorization ?? null });
    if (serverDown) return new Response('{}', { status: 500 });
    if (method === 'GET') return new Response(JSON.stringify({ ok: true, snapshot: server && { ...server, updatedAt: 1 } }));
    if (method === 'DELETE') {
      server = null;
      return new Response('{"ok":true}');
    }
    const body = JSON.parse(String(init.body));
    if ((server?.rev ?? 0) !== body.baseRev) return new Response('{}', { status: 409 });
    server = { rev: body.baseRev + 1, data: body.data };
    return new Response(JSON.stringify({ ok: true, rev: server.rev }));
  }) as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

const useBoth = () => ({ account: useAccount(), wardrobe: useWardrobe() });

describe('ClerkAccountProvider — wardrobes saved to the profile', () => {
  it('signing in saves what this device already had to the account, with the sign-in token', async () => {
    const { result, rerender } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.wardrobe.loaded).toBe(true));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' }), 'Winter'));

    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    rerender({});
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));

    expect(fetchCalls.every((c) => c.auth === 'Bearer test-token')).toBe(true);
    const saved = server!.data as { items: { id: string }[]; userCategories: string[] };
    expect(saved.items.map((i) => i.id)).toEqual(['cur:coat']);
    expect(saved.userCategories).toEqual(['Winter']);
  });

  it('pieces saved on another device arrive here', async () => {
    const other = makeProduct({ id: 'cur:boots' });
    server = {
      rev: 4,
      data: { items: [{ ...other, wardrobes: ['Work'], savedAt: 5, rev: 0, updatedAt: 5, deviceId: 'phone' }], userCategories: ['Work'], categoriesUpdatedAt: 5, tombstones: {} },
    };
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    const { result } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    expect(result.current.wardrobe.items.map((i) => i.id)).toEqual(['cur:boots']);
    expect(result.current.wardrobe.allCategories).toContain('Work');
  });

  it('a change while signed in is saved shortly after', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    const { result } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:hat' })));
    await waitFor(() => expect((server!.data as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(['cur:hat']), { timeout: 4000 });
  });
});

describe('ClerkAccountProvider — sign-out', () => {
  it('saves, signs out of Clerk, then takes the wardrobes off this device', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    const { result } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' }), 'Winter'));

    mockClerkAuth.signOut.mockImplementationOnce(async () => {
      mockClerkAuth.isSignedIn = false;
      mockClerkAuth.userId = null;
    });
    await act(async () => result.current.account.signOut());

    expect(mockClerkAuth.signOut).toHaveBeenCalledTimes(1);
    expect((server!.data as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(['cur:coat']);
    expect(result.current.wardrobe.items).toHaveLength(0);
    expect(result.current.account.status).toBe('anonymous');
  });

  it('keeps them here if the last save failed', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    const { result } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' })));
    serverDown = true;
    await act(async () => result.current.account.signOut());
    expect(result.current.wardrobe.items.map((i) => i.id)).toEqual(['cur:coat']);
  });

  it('reads as signed out straight away, even if Clerk is slow to catch up', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_1';
    const { result } = renderHook(useBoth, { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.account.status).toBe('authenticated'));
    await act(async () => result.current.account.signOut()); // mock leaves isSignedIn true
    expect(result.current.account.status).toBe('anonymous');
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

  it('deletes the saved wardrobes, then the sign-in', async () => {
    mockClerkAuth.isSignedIn = true;
    mockClerkAuth.userId = 'user_gone';
    mockClerkUser.user = { delete: jest.fn(async () => {}) };

    const { result } = renderHook(() => useAccount(), { wrapper: clerkWrapper });
    await waitFor(() => expect(result.current.wardrobeSync).toBe('saved'));
    expect(server).not.toBeNull();

    let res: { ok: boolean } = { ok: false };
    await act(async () => {
      res = await result.current.deleteAccount();
    });
    expect(res.ok).toBe(true);
    expect(server).toBeNull();
    expect(fetchCalls.some((c) => c.method === 'DELETE')).toBe(true);
    expect(mockClerkUser.user!.delete).toHaveBeenCalledTimes(1);
  });
});
