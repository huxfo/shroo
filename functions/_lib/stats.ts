/**
 * Shroo's own anonymous counters: how many visits, searches, product views,
 * wardrobe saves and clicks out to shops happen each day. They prove how well
 * Shroo turns visitors into shoppers at a shop, which is the part Shroo can
 * see (the sale itself happens on the shop's site; affiliate dashboards and
 * the shops' own analytics, via utm_source=shroo, show those).
 *
 * By default nothing personal is kept: no cookie, no id, no IP. Each event
 * just adds one to a running total for (day, kind, shop). "Visits that went on
 * to …" rows come from the page itself remembering, in memory only, what it
 * already reported during that one page load.
 *
 * Browsers that said yes to the counting cookie also send its random number.
 * For those, one row per browser per day notes how many visits it made and
 * whether it searched, viewed, saved or clicked through to a shop; one row per
 * browser notes the first and last day it was seen. Nothing else is kept with
 * it (no IP, no profile, no email, no shop or search words), and rows go after
 * about 13 months (see `forgetOldJourneys`).
 */
import { ALL_SHOPIFY_STORES } from '../../constants/catalog/live/stores';
import type { D1Database } from './cf';

/** Every kind of event the site may report, with what it means on the stats page. */
export const EVENT_KINDS = {
  visit: 'visits (each time the site is opened)',
  search: 'searches',
  view: 'product pages viewed',
  save: 'pieces saved to a wardrobe',
  buy: 'clicks through to a shop for one piece',
  cart: '“buy all” clicks through to a shop with several pieces',
  wardrobe_buy: 'presses of “buy whole wardrobe”',
  shop_visit: 'clicks to visit a shop’s home page',
  order: 'orders finished in a shop’s checkout opened on shroo',
  reach_search: 'visits that searched',
  reach_view: 'visits that viewed a product',
  reach_save: 'visits that saved a piece',
  reach_buy: 'visits that clicked through to a shop',
} as const;
export type EventKind = keyof typeof EVENT_KINDS;

export type StatEvent = { kind: EventKind; shop: string; valueMinor: number; items: number; term: string };

/** Shop names Shroo lists, so a made-up name can't land in the table. */
const SHOP_NAMES = new Map(ALL_SHOPIFY_STORES.map((s) => [s.brand.toLowerCase(), s.brand]));

const MAX_EVENTS = 20;
/** A single click is never worth more than £5,000 here; anything above is a bad reading, dropped to 0. */
const MAX_VALUE_MINOR = 500_000;

/** A search as it's counted: lower case, single spaces, letters/numbers/a few marks, at most 60 characters. */
export function cleanTerm(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const t = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'&\-.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  // Anything that looks like an email address or a long number isn't a search for clothes.
  if (/@|\d{6,}/.test(raw) || !t) return '';
  return t;
}

/** Reads `{ events: [...] }` from the page. Anything unknown is dropped, never stored. */
export function parseEvents(body: Record<string, unknown>): StatEvent[] {
  const list = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS) : [];
  const out: StatEvent[] = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const r = e as Record<string, unknown>;
    if (typeof r.kind !== 'string' || !(r.kind in EVENT_KINDS)) continue;
    const kind = r.kind as EventKind;
    const shop = typeof r.shop === 'string' ? (SHOP_NAMES.get(r.shop.trim().toLowerCase()) ?? '') : '';
    const v = typeof r.valueMinor === 'number' && Number.isFinite(r.valueMinor) ? Math.round(r.valueMinor) : 0;
    const items = typeof r.items === 'number' && Number.isFinite(r.items) ? Math.min(100, Math.max(1, Math.round(r.items))) : 1;
    out.push({ kind, shop, valueMinor: v > 0 && v <= MAX_VALUE_MINOR ? v : 0, items, term: kind === 'search' ? cleanTerm(r.term) : '' });
  }
  return out;
}

export const STATS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS stats_daily (
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    shop TEXT NOT NULL DEFAULT '',
    n INTEGER NOT NULL DEFAULT 0,
    items INTEGER NOT NULL DEFAULT 0,
    value_minor INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, kind, shop)
  )`,
  `CREATE TABLE IF NOT EXISTS stats_searches (
    day TEXT NOT NULL,
    term TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, term)
  )`,
  `CREATE TABLE IF NOT EXISTS stats_browsers (
    id TEXT PRIMARY KEY,
    first_day TEXT NOT NULL,
    last_day TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS stats_journeys (
    day TEXT NOT NULL,
    id TEXT NOT NULL,
    visits INTEGER NOT NULL DEFAULT 0,
    searched INTEGER NOT NULL DEFAULT 0,
    viewed INTEGER NOT NULL DEFAULT 0,
    saved INTEGER NOT NULL DEFAULT 0,
    clicked INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, id)
  )`,
];

/** The counting cookie's random number, if the page sent a well-formed one. */
export function parseCountId(raw: unknown): string {
  return typeof raw === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(raw) ? raw.toLowerCase() : '';
}

/** Rows older than this (about 13 months) are deleted. */
export const JOURNEY_KEEP_DAYS = 400;

/**
 * Notes one browser's steps today (only browsers that said yes to the counting
 * cookie). `extraVisit` is a visit counted before the yes, on the same page load.
 */
export async function recordJourney(db: D1Database, id: string, events: StatEvent[], extraVisit = false, now = new Date()): Promise<void> {
  if (!id) return;
  const day = now.toISOString().slice(0, 10);
  const has = (...kinds: EventKind[]) => (events.some((e) => kinds.includes(e.kind)) ? 1 : 0);
  const visits = events.filter((e) => e.kind === 'visit').length + (extraVisit ? 1 : 0);
  await db.batch([
    db
      .prepare(
        `INSERT INTO stats_browsers (id, first_day, last_day) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET last_day = MAX(last_day, excluded.last_day)`,
      )
      .bind(id, day, day),
    db
      .prepare(
        `INSERT INTO stats_journeys (day, id, visits, searched, viewed, saved, clicked) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (day, id) DO UPDATE SET visits = visits + excluded.visits, searched = MAX(searched, excluded.searched),
           viewed = MAX(viewed, excluded.viewed), saved = MAX(saved, excluded.saved), clicked = MAX(clicked, excluded.clicked)`,
      )
      .bind(day, id, visits, has('search'), has('view'), has('save'), has('buy', 'cart', 'wardrobe_buy')),
  ]);
}

/** Deletes journey rows past their keep-by date. Cheap; run now and then. */
export async function forgetOldJourneys(db: D1Database, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - JOURNEY_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  await db.batch([
    db.prepare('DELETE FROM stats_journeys WHERE day < ?').bind(cutoff),
    db.prepare('DELETE FROM stats_browsers WHERE last_day < ?').bind(cutoff),
  ]);
}

/** Adds the events to today's totals in one round trip. */
export async function recordEvents(db: D1Database, events: StatEvent[], now = new Date()): Promise<void> {
  if (!events.length) return;
  const day = now.toISOString().slice(0, 10);
  const statements = events.map((e) =>
    db
      .prepare(
        `INSERT INTO stats_daily (day, kind, shop, n, items, value_minor) VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT (day, kind, shop) DO UPDATE SET n = n + 1, items = items + excluded.items, value_minor = value_minor + excluded.value_minor`,
      )
      .bind(day, e.kind, e.shop, e.items, e.valueMinor),
  );
  for (const e of events) {
    if (e.term) {
      statements.push(
        db.prepare(`INSERT INTO stats_searches (day, term, n) VALUES (?, ?, 1) ON CONFLICT (day, term) DO UPDATE SET n = n + 1`).bind(day, e.term),
      );
    }
  }
  await db.batch(statements);
}

/** Robots and test browsers aren't shoppers. */
export function isRobot(userAgent: string | null): boolean {
  return !userAgent || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|python|curl|wget/i.test(userAgent);
}
