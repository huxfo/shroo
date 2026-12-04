import type { MaterialTopTabBarProps } from 'expo-router/js-top-tabs';

import { SiteHeader, type MainTab } from '@/components/web/SiteHeader';

/**
 * The top bar for the three main screens on every platform — the tab
 * layout's `tabBar` renderer (`app/(tabs)/_layout.tsx`); there is no other
 * tab bar. It's the site's one header (`SiteHeader`: menu, search, logo,
 * wardrobe, profile), wired to the tab navigator: the wardrobe and profile
 * buttons switch tabs, and the button for the tab you're on is marked.
 *
 * A search runs on the discover screen, wherever you started it. The logo
 * always goes home: back to the main feed, with any search cleared.
 */
export function WebTopNav({ state, navigation }: MaterialTopTabBarProps) {
  const homeRouteName = state.routes[0]?.name;
  return (
    <SiteHeader
      active={state.routes[state.index]?.name as MainTab | undefined}
      onHome={() => {
        if (homeRouteName) navigation.navigate(homeRouteName);
      }}
      onWardrobe={() => navigation.navigate('wardrobe')}
      onProfile={() => navigation.navigate('profile')}
    />
  );
}
