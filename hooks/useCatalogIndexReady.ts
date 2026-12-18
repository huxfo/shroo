import { useEffect, useSyncExternalStore } from 'react';

import { isCatalogIndexReady, requestFullCatalog, subscribeCatalogIndexReady } from '@/constants/catalog';

/**
 * True once the discovery index actually has data behind it. Always true
 * almost immediately on native (the capture is bundled); on web it's false
 * until the whole list is in (see `constants/catalog/live/catalogData.web.ts`)
 * — screens reading the catalog at mount use this to show a loading state
 * instead of mistaking "not fetched yet" for "nothing to show". Asking for it
 * starts that download at full speed if it's still waiting in the background.
 */
export function useCatalogIndexReady(): boolean {
  useEffect(() => {
    void requestFullCatalog();
  }, []);
  return useSyncExternalStore(subscribeCatalogIndexReady, isCatalogIndexReady, isCatalogIndexReady);
}
