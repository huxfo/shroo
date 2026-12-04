import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

/**
 * A stable, random id for this app install — not tied to any account, not a
 * hardware identifier. Used only to break ties between two copies of the same
 * record edited on different devices while offline (see `constants/sync`).
 * Generated once, cached in memory and on disk.
 */

const KEY = 'shroo.deviceId';
let cached: string | null = null;
let pending: Promise<string> | null = null;

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  if (pending) return pending;

  pending = (async () => {
    try {
      const existing = await AsyncStorage.getItem(KEY);
      if (existing) {
        cached = existing;
        return existing;
      }
    } catch {
      /* fall through to generating a fresh one for this session */
    }

    const fresh = Crypto.randomUUID();
    try {
      await AsyncStorage.setItem(KEY, fresh);
    } catch {
      /* couldn't persist — this session still gets a consistent id in memory */
    }
    cached = fresh;
    return fresh;
  })();

  return pending;
}

/** Synchronous best-effort read for call sites that can't await (falls back to a per-call random id). */
export function getDeviceIdSync(): string {
  return cached ?? Crypto.randomUUID();
}
