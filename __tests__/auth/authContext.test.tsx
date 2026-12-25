import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';

import type { AuthApi, AuthResult, Me } from '@/constants/authApi';
import { AccountProvider, LocalOnlyAccountProvider, useAccount } from '@/contexts/AuthContext';
import { ProfileProvider } from '@/contexts/ProfileContext';
import { SearchHistoryProvider } from '@/contexts/SearchHistoryContext';
import { StylePreferencesProvider } from '@/contexts/StylePreferencesContext';
import { WardrobeProvider, useWardrobe } from '@/contexts/WardrobeContext';
import { makeProduct } from '../helpers/factories';
import { captureConsole, resetStorage } from '../helpers/storage';

/**
 * Auth state transitions for Shroo's own sign-in. `AccountProvider` runs with
 * a stand-in for the sign-in calls (`fakeApi`), the wardrobe calls go to a
 * stand-in /api/account/wardrobe, and the phone's secure storage is a map.
 */

const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockSecure.set(k, v),
  deleteItemAsync: async (k: string) => void mockSecure.delete(k),
}));

const TOKEN = 'a'.repeat(64);
const fakeApi = {
  me: jest.fn(async (): Promise<Me> => ({ configured: true, user: null })),
  start: jest.fn(
    async (email: string): Promise<{ ok: true; signedIn: true; user: { id: string; email: string }; token: string | null } | { ok: true; signedIn: false } | { ok: false; error: string }> => ({
      ok: true,
      signedIn: true,
      user: { id: 'u_new', email },
      token: TOKEN,
    }),
  ),
  sendCode: jest.fn(async (_e: string): Promise<AuthResult> => ({ ok: true })),
  verifyCode: jest.fn(async (email: string, _c: string) => ({ ok: true as const, user: { id: 'u_1', email }, token: TOKEN })),
  signOut: jest.fn(async () => {}),
  deleteAccount: jest.fn(async () => {}),
} satisfies AuthApi;
const signedInAs = (id = 'u_1', email = 'a@example.test') => {
  mockSecure.set('shroo.session', TOKEN);
  fakeApi.me.mockImplementation(async () => ({ configured: true, user: { id, email } }));
};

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

const wrapper = ({ children }: { children: ReactNode }) => (
  <DataProviders>
    <AccountProvider api={fakeApi}>{children}</AccountProvider>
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
  mockSecure.clear();
  Object.values(fakeApi).forEach((f) => f.mockClear());
  fakeApi.me.mockImplementation(async () => ({ configured: true, user: null }));
  fakeApi.deleteAccount.mockImplementation(async () => {});
});
afterEach(() => con.restore());

describe('LocalOnlyAccountProvider', () => {
  it('is always anonymous and unconfigured, with no calls', async () => {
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

describe('AccountProvider — status transitions', () => {
  it('starts loading, then anonymous when signed out', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.configured).toBe(true);
    expect(result.current.userId).toBeNull();
  });

  it('is unconfigured when the site says sign-in is off', async () => {
    fakeApi.me.mockImplementation(async () => ({ configured: false, user: null }));
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.configured).toBe(false);
  });

  it('reports authenticated when the site knows this device', async () => {
    signedInAs('u_123', 'a@example.test');
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.userId).toBe('u_123');
    expect(result.current.email).toBe('a@example.test');
  });

  it('a right code signs in and keeps the token on the phone', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    let r: AuthResult = { ok: false, error: '' };
    await act(async () => {
      r = await result.current.verifyCode('new@example.test', '123456');
    });
    expect(r.ok).toBe(true);
    expect(result.current.status).toBe('authenticated');
    expect(result.current.email).toBe('new@example.test');
    expect(mockSecure.get('shroo.session')).toBe(TOKEN);
  });

  it('a new email signs straight in, with no code', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    let r: { ok: boolean; signedIn?: boolean } = { ok: false };
    await act(async () => {
      r = await result.current.start('fresh@example.test');
    });
    expect(r).toEqual({ ok: true, signedIn: true });
    expect(result.current.status).toBe('authenticated');
    expect(result.current.email).toBe('fresh@example.test');
    expect(mockSecure.get('shroo.session')).toBe(TOKEN);
  });

  it('an email with a profile waits for its code', async () => {
    fakeApi.start.mockImplementationOnce(async () => ({ ok: true, signedIn: false }));
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    let r: { ok: boolean; signedIn?: boolean } = { ok: false };
    await act(async () => {
      r = await result.current.start('known@example.test');
    });
    expect(r).toEqual({ ok: true, signedIn: false });
    expect(result.current.status).toBe('anonymous');
  });

  it('a wrong code leaves them signed out, with the reason', async () => {
    fakeApi.verifyCode.mockImplementationOnce(async () => ({ ok: false, error: 'that code isn’t right' }) as never);
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    let r: AuthResult = { ok: true };
    await act(async () => {
      r = await result.current.verifyCode('x@example.test', '000000');
    });
    expect(r).toEqual({ ok: false, error: 'that code isn’t right' });
    expect(result.current.status).toBe('anonymous');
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

describe('AccountProvider — wardrobes saved to the profile', () => {
  it('signing in saves what this device already had to the account, with the sign-in token', async () => {
    const { result, rerender } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.wardrobe.loaded).toBe(true));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' }), 'Winter'));

    await act(async () => {
      await result.current.account.verifyCode('a@example.test', '123456');
    });
    rerender({});
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));

    expect(fetchCalls.length).toBeGreaterThan(0);
    expect(fetchCalls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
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
    signedInAs();
    const { result } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    expect(result.current.wardrobe.items.map((i) => i.id)).toEqual(['cur:boots']);
    expect(result.current.wardrobe.allCategories).toContain('Work');
  });

  it('a change while signed in is saved shortly after', async () => {
    signedInAs();
    const { result } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:hat' })));
    await waitFor(() => expect((server!.data as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(['cur:hat']), { timeout: 4000 });
  });
});

describe('AccountProvider — sign-out', () => {
  it('saves, signs out on the site, then takes the wardrobes off this device', async () => {
    signedInAs();
    const { result } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' }), 'Winter'));

    await act(async () => result.current.account.signOut());

    expect(fakeApi.signOut).toHaveBeenCalledTimes(1);
    expect(mockSecure.has('shroo.session')).toBe(false);
    expect((server!.data as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(['cur:coat']);
    expect(result.current.wardrobe.items).toHaveLength(0);
    expect(result.current.account.status).toBe('anonymous');
  });

  it('keeps them here if the last save failed', async () => {
    signedInAs();
    const { result } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.account.wardrobeSync).toBe('saved'));
    await act(async () => result.current.wardrobe.toggle(makeProduct({ id: 'cur:coat' })));
    serverDown = true;
    await act(async () => result.current.account.signOut());
    expect(result.current.wardrobe.items.map((i) => i.id)).toEqual(['cur:coat']);
  });

  it('reads as signed out even if the site can’t be reached', async () => {
    signedInAs();
    fakeApi.signOut.mockImplementationOnce(async () => {
      throw new Error('offline');
    });
    const { result } = renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.account.status).toBe('authenticated'));
    await act(async () => result.current.account.signOut());
    expect(result.current.account.status).toBe('anonymous');
  });
});

describe('AccountProvider — account deletion', () => {
  it('reports failure rather than throwing when not signed in', async () => {
    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    const res = await result.current.deleteAccount();
    expect(res).toEqual({ ok: false, error: 'not signed in' });
  });

  it('surfaces a failure rather than swallowing it', async () => {
    signedInAs();
    fakeApi.deleteAccount.mockImplementation(async () => {
      throw new Error('delete 500');
    });

    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    const res = await result.current.deleteAccount();
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    expect(fakeApi.deleteAccount).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('authenticated');
  });

  it('deletes the profile on the site and signs this device out', async () => {
    signedInAs('u_gone');

    const { result } = renderHook(() => useAccount(), { wrapper });
    await waitFor(() => expect(result.current.wardrobeSync).toBe('saved'));
    expect(server).not.toBeNull();

    let res: { ok: boolean } = { ok: false };
    await act(async () => {
      res = await result.current.deleteAccount();
    });
    expect(res.ok).toBe(true);
    expect(fakeApi.deleteAccount).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('anonymous');
    expect(mockSecure.has('shroo.session')).toBe(false);
  });
});
