import { useCallback, useEffect, useRef, useState } from 'react';

import { revalidateProduct, type Product, type UnknownReason } from '@/constants/catalog';

/**
 * Reads price and stock from the retailers for the products currently on
 * screen.
 *
 * This is the hook that makes the feed live. The catalog's synchronous calls
 * only ever return what's already known — which, for a product nobody has
 * opened, is "it exists". Everything a shopper actually relies on comes from
 * here, per product, from the shop's own endpoint.
 *
 * Only what's visible gets checked. Verifying a whole 160-item feed up front
 * would be ~160 requests for data the user will mostly never look at; a
 * screenful is about a dozen, which measured at ~560ms for 12 in parallel. Ids
 * are checked once per mount and de-duplicated, so a tile scrolling in and out
 * of view doesn't re-ask.
 *
 * Results are applied in batches. A screenful of answers landing one-by-one
 * would re-render the list a dozen times in a second.
 */

export type VerifyFailure = { reason: UnknownReason; at: number };

const BATCH_MS = 120;

export function useLiveProducts() {
  /** Verified replacements, keyed by product id. */
  const [verified, setVerified] = useState<Record<string, Product>>({});
  /** Why a check failed, for products where it did. */
  const [failures, setFailures] = useState<Record<string, VerifyFailure>>({});

  const asked = useRef(new Set<string>());
  const pendingProducts = useRef<Record<string, Product>>({});
  const pendingFailures = useRef<Record<string, VerifyFailure>>({});
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (flushTimer.current) clearTimeout(flushTimer.current);
    };
  }, []);

  const flush = useCallback(() => {
    flushTimer.current = null;
    if (!alive.current) return;

    const products = pendingProducts.current;
    const fails = pendingFailures.current;
    pendingProducts.current = {};
    pendingFailures.current = {};

    if (Object.keys(products).length) setVerified((prev) => ({ ...prev, ...products }));
    if (Object.keys(fails).length) setFailures((prev) => ({ ...prev, ...fails }));
  }, []);

  const schedule = useCallback(() => {
    if (flushTimer.current) return;
    flushTimer.current = setTimeout(flush, BATCH_MS);
  }, [flush]);

  /** Check these ids, skipping any already asked about during this mount. */
  const verify = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        if (!id || asked.current.has(id)) continue;
        asked.current.add(id);

        void revalidateProduct(id).then((result) => {
          if (!alive.current) return;
          if (result.ok) pendingProducts.current[id] = result.product;
          else pendingFailures.current[id] = { reason: result.reason, at: Date.now() };
          schedule();
        });
      }
    },
    [schedule],
  );

  /**
   * Ask again for one product, ignoring the once-per-mount rule — for a
   * user-driven "check again" after a failure.
   */
  const recheck = useCallback(
    (id: string) => {
      asked.current.delete(id);
      setFailures((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      verify([id]);
    },
    [verify],
  );

  /** The best version of a product we have: the verified one, else as given. */
  const resolve = useCallback((item: Product): Product => verified[item.id] ?? item, [verified]);

  return { verify, recheck, resolve, verified, failures };
}
