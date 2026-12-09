import { reportError } from '@/constants/errorReporting';

import { localOnlyProvider } from './localProvider';
import type { RemoteSnapshot, SyncInfo, SyncProvider } from './types';

/**
 * The sync boundary — the account-sync counterpart to `constants/catalog`.
 * Screens and contexts call `pullStore` / `pushStore`, never a provider
 * directly, so wiring a real backend later is `setSyncProvider(realProvider)`
 * and nothing else changes.
 */

export * from './merge';
export * from './types';
export { localOnlyProvider } from './localProvider';

let provider: SyncProvider = localOnlyProvider;

/** Swap the sync backend (e.g. a future Convex/Supabase-backed provider). */
export function setSyncProvider(next: SyncProvider): void {
  provider = next;
}

export function getSyncProvider(): SyncProvider {
  return provider;
}

/** What the active provider is and does — for UI copy. */
export function syncInfo(): SyncInfo {
  return provider.info;
}

async function safely<T>(op: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    reportError(e, { scope: 'sync', detail: { op } });
    return fallback;
  }
}

/** Pull an account's snapshot of one store. Never throws — `null` on any failure, same as "nothing synced yet". */
export function pullStore<T>(storeKey: string, ownerId: string): Promise<RemoteSnapshot<T>> {
  return safely('pull', () => provider.pull<T>(storeKey, ownerId), null);
}

/** Push a merged snapshot up. Never throws — the local write already happened; a failed push just retries next sync. */
export function pushStore<T>(
  storeKey: string,
  ownerId: string,
  snapshot: { rev: number; updatedAt: number; data: T },
): Promise<{ rev: number } | null> {
  return safely('push', () => provider.push(storeKey, ownerId, snapshot), null);
}

/** Delete every store this account has synced. Part of account deletion — see README. */
export function deleteAccountSyncData(ownerId: string): Promise<void> {
  return safely('deleteAccountData', () => provider.deleteAccountData(ownerId), undefined);
}
export { createAccountProvider, SyncConflictError, ACCOUNT_STORES } from './accountProvider';
