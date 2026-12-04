import { useSyncExternalStore } from 'react';

import { catalogLoadStatus, subscribeCatalogLoadStatus, type CatalogLoadStatus } from '@/constants/catalog';

/**
 * Whether the product list is `loading`, `ready`, or `failed` to load — kept
 * separate so a failed download can be shown as one (with a retry, see
 * `retryCatalog`) instead of an endless spinner. The pre-rendered website
 * page is built before anything has loaded, so it renders as `loading`.
 */
export function useCatalogLoadStatus(): CatalogLoadStatus {
  return useSyncExternalStore(subscribeCatalogLoadStatus, catalogLoadStatus, () => 'loading');
}
