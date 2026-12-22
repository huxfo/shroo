import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Words } from '@/components/grid/Grid';
import { WardrobeView } from '@/components/wardrobe/WardrobeView';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { useWardrobe } from '@/contexts/WardrobeContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** LinkedIn, Instagram and Facebook open links in their own browser, which keeps its own storage. */
function useInAppBrowser(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') setInApp(/LinkedInApp|FBAN|FBAV|Instagram/i.test(navigator.userAgent));
  }, []);
  return inApp;
}

/** Everything you've saved, from every wardrobe, and the wardrobes themselves by name. */
export default function WardrobeScreen() {
  const router = useRouter();
  const inAppBrowser = useInAppBrowser();
  const { items, total, remove } = useWardrobe();
  return (
    <View style={s.screen}>
      <WardrobeView
        title="wardrobe"
        items={items}
        total={total}
        note={inAppBrowser ? <Words>you’re in an app’s own browser. open shroo in Safari or Chrome to keep your wardrobe.</Words> : null}
        onRemove={(it) => remove(it.id)}
        onBuy={() => router.push('/checkout')}
        empty="save pieces from any shop, sort them into wardrobes, then fill each shop’s basket in one go."
      />
      <WardrobeUndoBar raised />
    </View>
  );
}

const s = StyleSheet.create({ screen: { flex: 1 } });
