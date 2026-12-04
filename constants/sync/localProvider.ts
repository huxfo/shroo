import type { RemoteSnapshot, SyncProvider } from './types';

/**
 * The default sync provider. Real code, not a stub that pretends to succeed:
 * there is genuinely no backend to talk to yet, so every store stays
 * `ownerId: 'local'` forever and nothing is sent anywhere. Signing in with
 * Clerk still works — identity and sync are separate concerns — but nothing
 * will sync across devices until a real provider (with a database behind it)
 * is wired in via `setSyncProvider`. See `README.md`.
 */
export const localOnlyProvider: SyncProvider = {
  info: {
    id: 'local-only',
    status: 'local-only',
    label: 'this device only',
    disclaimer:
      'no account backend is connected in this build — signing in identifies you, but your data stays on this device and nothing is sent anywhere.',
  },

  pull: async <T>(): Promise<RemoteSnapshot<T>> => null,

  push: async <T>(_storeKey: string, _ownerId: string, snapshot: { rev: number; updatedAt: number; data: T }) => ({
    rev: snapshot.rev,
  }),

  deleteAccountData: async () => {},
};
