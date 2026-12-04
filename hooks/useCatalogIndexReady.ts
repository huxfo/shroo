import { useSyncExternalStore } from 'react';

import { isCatalogIndexReady, subscribeCatalogIndexReady } from '@/constants/catalog';

/**
 * True once the discovery index actually has data behind it. Always true
 * almost immediately on native (the capture is bundled); on web it's false
 * for the brief window before `liveCatalog.hydrate()`'s fetch resolves (see
 * `constants/catalog/live/catalogData.web.ts`) — screens reading the catalog
 * at mount use this to show a loading state instead of mistaking "not
 * fetched yet" for "nothing to show".
 */
export function useCatalogIndexReady(): boolean {
  return useSyncExternalStore(subscribeCatalogIndexReady, isCatalogIndexReady, isCatalogIndexReady);
}
