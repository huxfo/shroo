/**
 * Live GBP conversion for every price this app shows. The catalogue spans
 * USD, AUD, EUR and GBP shops; the product asked for one currency throughout
 * regardless of which the shop itself prices in — see
 * `constants/catalog/README.md`.
 *
 * Rates come from a real, free, no-key FX API (exchangerate-api.com's open
 * tier, CORS-open, updated roughly daily) — never a hard-coded or guessed
 * number, same rule this app applies to price and stock everywhere else.
 * Fetched once per app session and cached; if the fetch never lands, a price
 * in a foreign currency is treated the same as any other unconfirmed value —
 * not shown, rather than shown in the wrong currency or at a stale rate.
 */

import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';

const RATES_URL = 'https://open.er-api.com/v6/latest/GBP';

/**
 * Every shop Shroo shows now prices in pounds, so there's nothing to convert
 * and no reason for a visitor's browser to contact a currency service. If a
 * non-GBP shop is ever shown again, rates are fetched as before (and a price
 * with no real rate stays hidden).
 */
const NEEDS_RATES = SHOPIFY_STORES.some((s) => s.currency !== 'GBP');

/** Whether any shown shop needs converting at all — callers skip {@link hydrateExchangeRates} when not. */
export function exchangeRatesNeeded(): boolean {
  return NEEDS_RATES;
}
/** Re-fetch after this long — the source itself only updates roughly daily. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

type RatesState = { rates: Record<string, number>; fetchedAt: number } | null;

let state: RatesState = null;
let inFlight: Promise<void> | null = null;

async function doFetch(): Promise<void> {
  try {
    const res = await fetch(RATES_URL);
    if (!res.ok) return;
    const body: any = await res.json();
    const rates = body?.rates;
    if (!rates || typeof rates !== 'object') return;
    const clean: Record<string, number> = {};
    for (const [code, rate] of Object.entries(rates)) {
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) clean[code] = rate;
    }
    clean.GBP = 1;
    state = { rates: clean, fetchedAt: Date.now() };
  } catch {
    /* keep whatever we had, if anything — never throw into a caller's hydrate */
  }
}

/** Fetch (or refresh, past {@link MAX_AGE_MS}) the GBP rate table. Safe to call repeatedly. */
export async function hydrateExchangeRates(): Promise<void> {
  if (state && Date.now() - state.fetchedAt < MAX_AGE_MS) return;
  if (!inFlight) inFlight = doFetch().finally(() => (inFlight = null));
  await inFlight;
}

/** Whether a real rate is in hand right now — for a caller deciding whether to wait. */
export function exchangeRatesReady(): boolean {
  return state !== null;
}

/** Test-only: drop the cached rates so the next hydrate re-fetches for real. */
export function resetExchangeRates(): void {
  state = null;
  inFlight = null;
}

/**
 * `minor` units of `currency` → minor units of GBP, at the last confirmed
 * rate. `undefined` when `currency` isn't GBP and no real rate for it has
 * ever been fetched — the caller's job is to treat that exactly like any
 * other unconfirmed price, not to fall back to the original number under the
 * wrong currency.
 */
export function convertToGBPMinor(minor: number, currency: string): number | undefined {
  const code = currency.toUpperCase();
  if (code === 'GBP') return minor;
  const rate = state?.rates[code];
  if (!rate) return undefined;
  return Math.round(minor / rate);
}
