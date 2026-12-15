/**
 * Anonymous counting for Shroo's stats page (/api/admin/stats): visits,
 * searches, product views, wardrobe saves and clicks out to shops.
 *
 * By default: no cookie, no local storage, no id. The page sends "one more
 * of these" and the server adds it to a daily total. Whether this visit has
 * already searched / viewed / saved / bought is remembered in memory only, so
 * it resets when the page is closed or reloaded; that's what a "visit" is here.
 *
 * Only if the shopper says yes to counting on the cookie banner, shroo sets
 * one first-party cookie, `shroo_count`, holding a random number, and sends
 * that number with the counts. That lets the stats page tell new browsers
 * from returning ones and follow a browser's steps (visit, search, view,
 * save, click to a shop) across visits. It's never linked to a profile, an
 * email or an IP address. Saying no, or erasing this device on the account
 * page, deletes the cookie.
 *
 * Only shroo.uk itself counts, so previews and local testing don't muddy the
 * real numbers. Add `?count=1` to a preview's address to try it there.
 */
import { Platform } from 'react-native';

import { countConsent, subscribeCountConsent } from '@/constants/consent';

export type TrackKind = 'visit' | 'search' | 'view' | 'save' | 'buy' | 'cart' | 'wardrobe_buy' | 'shop_visit' | 'order';
export type TrackDetails = { shop?: string; valueMinor?: number; items?: number; term?: string };
type Sent = TrackDetails & { kind: string };

/** First time in a visit each of these happens, the funnel row goes up too. */
const REACH: Partial<Record<TrackKind, string>> = { search: 'reach_search', view: 'reach_view', save: 'reach_save', buy: 'reach_buy', cart: 'reach_buy', wardrobe_buy: 'reach_buy' };

let queue: Sent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const reached = new Set<string>();
let visitCounted = false;
let listening = false;
let watchingConsent = false;

export const COUNT_COOKIE = 'shroo_count';
/** A year; after that the banner's answer still stands but a fresh number is made. */
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

function readCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const m = (document.cookie ?? '').match(/(?:^|;\s*)shroo_count=([A-Za-z0-9-]{16,64})/);
  return m?.[1];
}

function writeCookie(value: string, maxAge: number): void {
  if (typeof document === 'undefined') return;
  const secure = window.location?.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COUNT_COOKIE}=${value}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

function randomId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Deletes the counting cookie (said no, or erased this device). */
export function forgetCountCookie(): void {
  try {
    if (readCookie()) writeCookie('', 0);
  } catch {}
}

/**
 * The random number in the counting cookie, made the first time it's needed,
 * but only after a yes. Undefined without one (and the cookie is removed).
 */
export function countId(): string | undefined {
  if (Platform.OS !== 'web') return undefined;
  try {
    if (countConsent() !== 'yes') {
      forgetCountCookie();
      return undefined;
    }
    let id = readCookie();
    if (!id) {
      id = randomId();
      writeCookie(id, COOKIE_MAX_AGE);
      if (readCookie() !== id) return undefined; // cookies blocked: count without one
    }
    return id;
  } catch {
    return undefined;
  }
}

/** Reacts to the banner: a yes mid-visit still counts this visit for the browser; a no deletes the cookie. */
function watchConsent(): void {
  if (watchingConsent) return;
  watchingConsent = true;
  subscribeCountConsent(() => {
    if (countConsent() !== 'yes') {
      forgetCountCookie();
      return;
    }
    // A visit still waiting in the queue will go with the number anyway.
    if (!visitCounted || !countingHere() || queue.some((e) => e.kind === 'visit')) return;
    const id = countId();
    if (!id) return;
    send({ events: [], id, visit: true });
  });
}

function send(body: { events: Sent[]; id?: string; visit?: boolean }): void {
  try {
    void fetch('/api/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    // Counting must never get in a shopper's way.
  }
}

function countingHere(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return false;
  const host = window.location?.hostname ?? '';
  if (host === 'shroo.uk' || host === 'www.shroo.uk') return true;
  return /[?&]count=1\b/.test(window.location?.search ?? '');
}

function flush(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const events = queue.slice(0, 20);
  queue = queue.slice(20);
  const id = countId();
  send(id ? { events, id } : { events });
  if (queue.length) flush();
}

function listenForLeave(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  // Send whatever's waiting when the tab is hidden or closed.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', flush);
}

/** Counts one thing that happened. Safe to call anywhere; does nothing off shroo.uk. */
export function track(kind: TrackKind, details: TrackDetails = {}): void {
  if (!countingHere()) return;
  listenForLeave();
  watchConsent();
  queue.push({ kind, ...details });
  const reach = REACH[kind];
  if (reach && !reached.has(reach)) {
    reached.add(reach);
    queue.push({ kind: reach });
  }
  // Clicks out are sent straight away (the page may be about to go);
  // everything else waits a moment so a few events go in one request.
  if (kind === 'buy' || kind === 'cart' || kind === 'wardrobe_buy' || kind === 'shop_visit' || kind === 'order' || queue.length >= 10) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

/** Counts the visit itself, once per page load. */
export function trackVisit(): void {
  if (visitCounted) return;
  visitCounted = true;
  track('visit');
}

/** For tests only. */
export function _resetAnalytics(): void {
  queue = [];
  reached.clear();
  visitCounted = false;
  if (timer) clearTimeout(timer);
  timer = undefined;
}
