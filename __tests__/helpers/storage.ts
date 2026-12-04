import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Helpers for the persistence suites. The AsyncStorage module is the official
 * in-memory mock (wired in `jest.setup.js`).
 */

/**
 * Capture (and quieten) `console.warn` / `console.error` for a test that
 * deliberately triggers them — the storage layer and `reportError` are loud on
 * purpose, and the assertion is usually "it warned", not the noise. Returns the
 * spies; restore in `afterEach`.
 */
export function captureConsole() {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  return {
    warn,
    error,
    restore: () => {
      warn.mockRestore();
      error.mockRestore();
    },
  };
}

/** Wipe the mock store — call in `beforeEach`. */
export async function resetStorage(): Promise<void> {
  await AsyncStorage.clear();
}

/** Write a raw string under a key (to simulate whatever was persisted before). */
export async function seedRaw(key: string, raw: string): Promise<void> {
  await AsyncStorage.setItem(key, raw);
}

/** Write a value as the current envelope shape `{ v, data }`. */
export async function seedEnvelope(key: string, version: number, data: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify({ v: version, data }));
}

/** Read a key back as a parsed value (or null). */
export async function readParsed(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  return raw == null ? null : JSON.parse(raw);
}

/**
 * Make the next `AsyncStorage.getItem` / `.setItem` call reject, to exercise the
 * IO failure paths. `mockImplementationOnce` auto-consumes, so the mock falls
 * straight back to its normal in-memory behaviour afterwards — nothing to
 * restore. (Do NOT `jest.spyOn` the async-storage mock: restoring the spy
 * replaces its implementation with a bare `jest.fn()`.)
 */
export function breakStorageIO(op: 'getItem' | 'setItem'): void {
  (AsyncStorage[op] as jest.Mock).mockImplementationOnce(() =>
    Promise.reject(new Error('disk is on fire')),
  );
}
