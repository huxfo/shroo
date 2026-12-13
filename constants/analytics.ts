/**
 * Anonymous counting for Shroo's stats page (/api/admin/stats): visits,
 * searches, product views, wardrobe saves and clicks out to shops.
 *
 * No cookie, no local storage, no id. The page sends "one more of these"
 * and the server adds it to a daily total. Whether this visit has already
 * searched / viewed / saved / bought is remembered in memory only, so it
 * resets when the page is closed or reloaded; that's what a "visit" is here.
 *
 * Only shroo.uk itself counts, so previews and local testing don't muddy the
 * real numbers. Add `?count=1` to a preview's address to try it there.
 */
import { Platform } from 'react-native';

export type TrackKind = 'visit' | 'arrival' | 'search' | 'view' | 'save' | 'buy' | 'cart' | 'wardrobe_buy' | 'shop_visit';
export type TrackDetails = { shop?: string; valueMinor?: number; items?: number; term?: string; from?: string };
type Sent = TrackDetails & { kind: string };

/** First time in a visit each of these happens, the funnel row goes up too. */
const REACH: Partial<Record<TrackKind, string>> = { search: 'reach_search', view: 'reach_view', save: 'reach_save', buy: 'reach_buy', cart: 'reach_buy', wardrobe_buy: 'reach_buy' };

let queue: Sent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const reached = new Set<string>();
let visitCounted = false;
let listening = false;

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
  try {
    void fetch('/api/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ events }),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    // Counting must never get in a shopper's way.
  }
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
  queue.push({ kind, ...details });
  const reach = REACH[kind];
  if (reach && !reached.has(reach)) {
    reached.add(reach);
    queue.push({ kind: reach });
  }
  // Clicks out are sent straight away (the page may be about to go);
  // everything else waits a moment so a few events go in one request.
  if (kind === 'buy' || kind === 'cart' || kind === 'wardrobe_buy' || kind === 'shop_visit' || queue.length >= 10) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

/**
 * Where a tagged link says this visit came from, as "source/campaign" — e.g.
 * a sticker's QR code, shroo.uk/?utm_source=sticker&utm_campaign=laptop, is
 * "sticker/laptop". Only letters, numbers, - and _ survive; '' if untagged.
 */
export function arrivedFrom(search: string): string {
  const q = new URLSearchParams(search);
  const clean = (v: string | null) => (v ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
  const source = clean(q.get('utm_source'));
  if (!source) return '';
  const campaign = clean(q.get('utm_campaign'));
  return campaign ? `${source}/${campaign}` : source;
}

/** Counts the visit itself, once per page load, and where it came from if the link was tagged. */
export function trackVisit(): void {
  if (visitCounted) return;
  visitCounted = true;
  track('visit');
  const from = typeof window === 'undefined' ? '' : arrivedFrom(window.location?.search ?? '');
  if (from) track('arrival', { from });
}

/** For tests only. */
export function _resetAnalytics(): void {
  queue = [];
  reached.clear();
  visitCounted = false;
  if (timer) clearTimeout(timer);
  timer = undefined;
}
