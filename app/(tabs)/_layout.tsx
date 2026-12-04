import { Slot } from 'expo-router';
import { TopTabs } from 'expo-router/js-top-tabs';
import { Platform } from 'react-native';

import { WebTopNav } from '@/components/web/WebTopNav';
import { isWebGateActive } from '@/constants/webGate';

/**
 * Gated web (`constants/webGate.ts`) only ever reaches "index" here — the
 * other two tabs redirect away before this layout even mounts (see
 * `app/_layout.tsx`) — so there is no tab bar worth showing: a bar offering
 * "wardrobe"/"you" that just bounces back to "/" would look broken, not like
 * a landing page. `<Slot />` renders the matched child with no navigator
 * chrome at all.
 */
export default function TabsLayout() {
  if (isWebGateActive()) return <Slot />;
  return <RealTabsLayout />;
}

function RealTabsLayout() {
  return (
    <TopTabs
      // Every platform — the website at any width and the app — gets the same
      // chrome as the desktop site: the centred Shroo logo at the top
      // (`WebTopNav`), no tab bar. Wardrobe and profile are the red buttons
      // on the discover screen's header, and the logo always leads home. The
      // app keeps a swipe between the three screens as a shortcut; the
      // website doesn't, where it would fight the browser's own gestures.
      tabBarPosition="top"
      tabBar={WebTopNav}
      screenOptions={{ swipeEnabled: Platform.OS !== 'web' }}>
      <TopTabs.Screen name="index" options={{ title: 'discover' }} />
      <TopTabs.Screen name="wardrobe" options={{ title: 'wardrobe' }} />
      <TopTabs.Screen name="profile" options={{ title: 'you' }} />
    </TopTabs>
  );
}
