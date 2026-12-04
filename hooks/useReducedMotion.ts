import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the OS "reduce motion" setting is on. One shared subscription for the
 * whole app — components bind through `useSyncExternalStore`, so it's cheap even
 * on every list tile.
 */

let current = false;
let started = false;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

function start() {
  if (started) return;
  started = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((v) => {
      if (v !== current) {
        current = v;
        notify();
      }
    })
    .catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
    if (v !== current) {
      current = v;
      notify();
    }
  });
}

function subscribe(cb: () => void) {
  start();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => false,
  );
}
