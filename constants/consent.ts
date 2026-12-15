/**
 * The two things the cookie banner asks, each kept in this browser only.
 *
 * Affiliate links: an affiliate network sets a cookie on its own site when a
 * shopper follows a link through it, to record that Shroo sent them. Under
 * PECR (the UK cookie rules) that needs the shopper's say-so first. Until they
 * agree, every link goes straight to the shop with nothing in between.
 *
 * Counting: with a yes, shroo sets one cookie of its own holding a random
 * number, so the stats page can tell a returning browser from a new one (see
 * `constants/analytics.ts`). Without a yes, nothing is set and counting stays
 * the anonymous daily totals it always was.
 */
import { useSyncExternalStore } from 'react';

export type Consent = 'yes' | 'no' | undefined;
export type AffiliateConsent = Consent;

function consentStore(key: string) {
  const listeners = new Set<() => void>();
  let memory: Consent;

  const read = (): Consent => {
    try {
      const v = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      if (v === 'yes' || v === 'no') return v;
    } catch {
      // Storage blocked (private mode, say): fall back to this visit's answer.
    }
    return memory;
  };
  const set = (value: 'yes' | 'no' | undefined) => {
    memory = value;
    try {
      if (typeof localStorage !== 'undefined') {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
      }
    } catch {
      // Kept in memory for this visit instead.
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const use = (): Consent => useSyncExternalStore(subscribe, read, () => undefined);
  return { read, set, subscribe, use };
}

const affiliate = consentStore('shroo:affiliate-consent');
const counting = consentStore('shroo:count-consent');

export const affiliateConsent = affiliate.read;
export const setAffiliateConsent = (value: 'yes' | 'no'): void => affiliate.set(value);
/** Forget the answer, so the banner asks again. */
export const resetAffiliateConsent = (): void => affiliate.set(undefined);
export const useAffiliateConsent = affiliate.use;

/** Whether this browser said yes to the counting cookie. */
export const countConsent = counting.read;
export const setCountConsent = (value: 'yes' | 'no'): void => counting.set(value);
export const resetCountConsent = (): void => counting.set(undefined);
export const useCountConsent = counting.use;
export const subscribeCountConsent = counting.subscribe;

/** What the banner still has to ask, given whether affiliate links are switched on. */
export function bannerAsks(affiliateOn: boolean, aff: Consent, count: Consent): { affiliate: boolean; count: boolean } {
  return { affiliate: affiliateOn && aff === undefined, count: count === undefined };
}
