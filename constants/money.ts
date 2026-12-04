/**
 * Money, kept honest.
 *
 * Every price in this app is carried as an integer number of *minor units*
 * (cents, pence — the smallest unit the currency actually trades in) paired
 * with its ISO 4217 code, from the moment it's parsed off a retailer's wire
 * format until the moment it's formatted for display. Two bugs this is built
 * to make impossible:
 *
 *   - **summing different currencies as if they were the same one.** Every
 *     price a shop confirms today gets converted to GBP before it ever
 *     becomes a `Product` (`constants/exchangeRates.ts`) — but a wardrobe
 *     item saved before that existed can still carry whatever currency its
 *     shop priced in at the time. A total still has to group by the
 *     currency a price actually came in, not assume one, for exactly that
 *     transition period.
 *   - **losing precision across a sum.** A price that's briefly a float (even
 *     a well-behaved one like `19.99`) accumulates binary rounding error the
 *     more of them get added together. Integers don't.
 *
 * `decimalToMinor` is the *only* place a price is allowed to pass through a
 * float — converting a retailer's decimal string ("19.99") into exact minor
 * units (1999) the moment it's read. Everything downstream of that — parsing,
 * comparing, summing — is integer arithmetic. Formatting back to a display
 * string (`formatMoney`) is the only other place minor units touch division,
 * and only once, at the very end, never before a sum.
 *
 * All five currencies the shops in this catalogue trade in — USD, GBP, EUR,
 * AUD, CAD — use 100 minor units per major unit. A zero-decimal currency
 * (JPY, say) would need every caller of `MINOR_PER_MAJOR` revisited, not just
 * this file.
 */

import { isFiniteNum, isNonEmptyStr } from '@/constants/storage';

export const MINOR_PER_MAJOR = 100;

export const CURRENCY_SYMBOL: Record<string, string> = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  AUD: 'A$',
  CAD: 'C$',
};

/**
 * A retailer-published decimal amount ("55.00", "19.99", or the equivalent
 * number) → integer minor units (5500, 1999). The `Math.round` here isn't a
 * loss of precision, it's recovering the exact cents a 2-decimal price always
 * has from a float that briefly overshoots due to binary rounding
 * (`19.99 * 100 === 1998.9999999999998`).
 */
export function decimalToMinor(decimal: string | number | undefined): number | undefined {
  if (decimal === undefined) return undefined;
  // An empty/whitespace string isn't a price — but `Number('')` is `0`, not
  // `NaN`, so without this check a malformed "" would silently become $0.00
  // rather than no price at all.
  if (typeof decimal === 'string' && decimal.trim() === '') return undefined;
  const n = typeof decimal === 'number' ? decimal : Number(decimal);
  return Number.isFinite(n) ? Math.round(n * MINOR_PER_MAJOR) : undefined;
}

/**
 * Integer minor units + an ISO 4217 code → a formatted price, e.g.
 * `(5500, 'GBP')` → `"£55.00"`, `(123262, 'GBP')` → `"£1,232.62"`. The
 * thousands are grouped by hand rather than by `toLocaleString`, so a price
 * reads the same on every device whatever its locale.
 */
export function formatMoney(minor: number, currency: string): string {
  const symbol = CURRENCY_SYMBOL[currency] ?? '';
  const [whole, pence] = (minor / MINOR_PER_MAJOR).toFixed(2).split('.');
  return `${symbol}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${pence}`;
}

/**
 * What a set of priced things add up to, kept apart by currency rather than
 * assumed to be one. `unpriced` counts items with no confirmed price —
 * excluded from `parts`, never silently counted as zero.
 */
export type MoneyTotal = {
  parts: { currency: string; minor: number }[];
  unpriced: number;
};

/** Sum a list of `{ priceMinor, currency }` pairs, grouped by currency. */
export function sumMoney(amounts: Iterable<{ priceMinor?: number; currency?: string }>): MoneyTotal {
  const sums = new Map<string, number>();
  let unpriced = 0;
  for (const { priceMinor, currency } of amounts) {
    if (priceMinor === undefined || !currency) {
      unpriced += 1;
      continue;
    }
    sums.set(currency, (sums.get(currency) ?? 0) + priceMinor);
  }
  return {
    parts: [...sums.entries()]
      .map(([currency, minor]) => ({ currency, minor }))
      .sort((a, b) => b.minor - a.minor),
    unpriced,
  };
}

/** A total as one short string, e.g. `"$120.00 + £45.00"`, `"—"` if there's nothing, or just the unpriced note. */
export function formatMoneyTotal(total: MoneyTotal): string {
  if (total.parts.length === 0) return total.unpriced ? 'no confirmed prices' : '—';
  return total.parts.map((p) => formatMoney(p.minor, p.currency)).join(' + ');
}

/** The full line, including how many items couldn't be priced. */
export function describeMoneyTotal(total: MoneyTotal): string {
  const base = formatMoneyTotal(total);
  if (!total.unpriced) return base;
  return `${base} · ${total.unpriced} unpriced`;
}

export type RepairedMoney = {
  price?: string;
  priceMinor?: number;
  currency?: string;
  wasPrice?: string;
  wasPriceMinor?: number;
};

/**
 * Repairs a persisted record's price fields as one unit — never partially.
 * `price` / `priceMinor` / `currency` (and `wasPrice` / `wasPriceMinor`) are
 * only ever all present or all absent on a real `Product`; a stored record
 * missing one of the three can't be trusted for the others either.
 *
 * This is also the migration path from before this module existed: an old
 * record's bare `priceValue` (a major-unit number with no currency at all)
 * has no way to know whether that number was dollars or pounds, so it comes
 * back unpriced rather than guessed at.
 */
export function repairMoney(v: Record<string, unknown>): RepairedMoney {
  const priceMinor = isFiniteNum(v.priceMinor) ? v.priceMinor : undefined;
  const currency = isNonEmptyStr(v.currency) ? v.currency : undefined;
  const hasPrice = priceMinor !== undefined && currency !== undefined && isNonEmptyStr(v.price);
  if (!hasPrice) return { price: undefined, priceMinor: undefined, currency: undefined, wasPrice: undefined, wasPriceMinor: undefined };

  const wasPriceMinor = isFiniteNum(v.wasPriceMinor) ? v.wasPriceMinor : undefined;
  const hasWasPrice = wasPriceMinor !== undefined && isNonEmptyStr(v.wasPrice);
  return {
    price: v.price as string,
    priceMinor,
    currency,
    wasPrice: hasWasPrice ? (v.wasPrice as string) : undefined,
    wasPriceMinor: hasWasPrice ? wasPriceMinor : undefined,
  };
}
