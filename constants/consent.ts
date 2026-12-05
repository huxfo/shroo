/**
 * Whether the shopper has agreed to affiliate links.
 *
 * An affiliate network sets a cookie on its own site when a shopper follows a
 * link through it, to record that Shroo sent them. Under PECR (the UK cookie
 * rules) that needs the shopper's say-so first. Until they agree, every link
 * goes straight to the shop with nothing in between: Shroo earns nothing, and
 * nothing is tracked. The choice is kept in this browser only.
 */
import { useSyncExternalStore } from 'react';

export type AffiliateConsent = 'yes' | 'no' | undefined;

const KEY = 'shroo:affiliate-consent';
const listeners = new Set<() => void>();
let memory: AffiliateConsent;

function read(): AffiliateConsent {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (v === 'yes' || v === 'no') return v;
  } catch {
    // Storage blocked (private mode, say): fall back to this visit's answer.
  }
  return memory;
}

export function affiliateConsent(): AffiliateConsent {
  return read();
}

export function setAffiliateConsent(value: 'yes' | 'no'): void {
  memory = value;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, value);
  } catch {
    // Kept in memory for this visit instead.
  }
  listeners.forEach((l) => l());
}

/** Forget the answer, so the banner asks again. */
export function resetAffiliateConsent(): void {
  memory = undefined;
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAffiliateConsent(): AffiliateConsent {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
