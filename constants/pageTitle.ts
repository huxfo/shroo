import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * The browser-tab title for a page whose name depends on what it shows (a
 * product, a story). `undefined` while it's still loading leaves the title
 * alone. The root layout (`app/_layout.tsx`) names every other page and
 * leaves these ones to set their own.
 */
export function usePageTitle(title: string | undefined): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || !title) return;
    document.title = `${title} · shroo`.toLowerCase(); // lower case, like every tab title
  }, [title]);
}

/** Pages whose title is the thing they show — they call `usePageTitle` themselves. */
export const SELF_TITLED_PREFIXES = ['/listing/', '/story/', '/shops/'];
