/**
 * The default (un-submitted) browse feed, blended toward what someone has
 * actually searched for before — without ever showing them only that. A feed
 * made of nothing but repeats of old searches stops being a discovery feed;
 * a flat shuffle ignores the one explicit signal a shopper has given about
 * what they're after. 65% similar / 35% new is the balance the product asked
 * for.
 *
 * "Similar" is deliberately not a new matching engine: a past search is run
 * back through the real `searchProducts` the search screen itself uses, so
 * "similar to what you searched" means exactly what re-running that search
 * would show — no separate notion of similarity that could disagree with it.
 */

import { browseProducts, searchProducts, type Product } from './catalog';

export const SIMILAR_SHARE = 0.65;

export type PastSearch = { query: string; descriptors: string[] };

export function recommendedFeed(history: PastSearch[], limit: number): Product[] {
  if (limit <= 0) return [];
  if (history.length === 0) return browseProducts({ limit });

  const similarTarget = Math.round(limit * SIMILAR_SHARE);
  const seen = new Set<string>();
  const similar: Product[] = [];

  // `history` is newest-first, so a recent search outweighs an old one —
  // each one contributes until the similar bucket is full.
  for (const entry of history) {
    if (similar.length >= similarTarget) break;
    const hits = searchProducts(entry.query, { descriptors: entry.descriptors, limit: similarTarget * 2 });
    for (const p of hits) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      similar.push(p);
      if (similar.length >= similarTarget) break;
    }
  }

  const newTarget = Math.max(0, limit - similar.length);
  const fresh: Product[] = [];
  if (newTarget > 0) {
    for (const p of browseProducts({ limit: Math.max(limit * 2, newTarget * 4) })) {
      if (seen.has(p.id)) continue;
      fresh.push(p);
      if (fresh.length >= newTarget) break;
    }
  }

  return interleave(similar, fresh);
}

/**
 * Weave two lists through each other in roughly `a`'s share of the total,
 * spread across the whole output — not `a` then `b` as two solid blocks.
 * Deterministic: same inputs, same order, so a render doesn't reshuffle a
 * feed someone's already scrolling.
 */
function interleave<T>(a: T[], b: T[]): T[] {
  const total = a.length + b.length;
  const out: T[] = [];
  let ai = 0;
  let bi = 0;
  for (let i = 0; i < total; i++) {
    const remaining = total - i;
    const aRemaining = a.length - ai;
    const bRemaining = b.length - bi;
    const takeA = aRemaining > 0 && (bRemaining === 0 || aRemaining / remaining >= a.length / total);
    out.push(takeA ? a[ai++] : b[bi++]);
  }
  return out;
}
