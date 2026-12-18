import { useEffect, useSyncExternalStore } from 'react';

import { catalogLoadStatus, catalogPreviewVersion, requestFullCatalog, subscribeCatalogLoadStatus, type CatalogLoadStatus } from '@/constants/catalog';

/**
 * Whether the product list is `loading`, `ready`, or `failed` to load — kept
 * separate so a failed download can be shown as one (with a retry, see
 * `retryCatalog`) instead of an endless spinner. The pre-rendered website
 * page is built before anything has loaded, so it renders as `loading`.
 *
 * On the website the first screen only loads a small starter list, and the
 * rest follows in the background. A screen asking this needs the whole list
 * (`ready`), so asking starts it at full speed — pass `needsAll: false` from
 * a screen that can show the starter pieces meanwhile (the home page).
 */
export function useCatalogLoadStatus(needsAll = true): CatalogLoadStatus {
  useEffect(() => {
    if (needsAll) void requestFullCatalog();
  }, [needsAll]);
  return useSyncExternalStore(subscribeCatalogLoadStatus, catalogLoadStatus, () => 'loading');
}

/**
 * Bumps each time early pieces arrive on the website before the full list
 * (the starter file, or the one shop a product link asked for); `-1` once the
 * full list is in. Use it as a dependency to rebuild what's shown from them.
 */
export function useCatalogPreviewVersion(): number {
  return useSyncExternalStore(subscribeCatalogLoadStatus, catalogPreviewVersion, () => 0);
}
