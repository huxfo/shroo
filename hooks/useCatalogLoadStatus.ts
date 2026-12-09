import { useSyncExternalStore } from 'react';

import { catalogLoadStatus, catalogPreviewVersion, subscribeCatalogLoadStatus, type CatalogLoadStatus } from '@/constants/catalog';

/**
 * Whether the product list is `loading`, `ready`, or `failed` to load — kept
 * separate so a failed download can be shown as one (with a retry, see
 * `retryCatalog`) instead of an endless spinner. The pre-rendered website
 * page is built before anything has loaded, so it renders as `loading`.
 */
export function useCatalogLoadStatus(): CatalogLoadStatus {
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
