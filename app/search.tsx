import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SearchBody } from '@/components/search/SearchBody';
import { useClose } from '@/components/ui/SheetPage';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Search as a page of its own — the same `SearchBody` the top bar drops
 * down, with room for "add a detail" tags under the field. Running a search
 * lands on the home page, which is where results show.
 */
export default function SearchScreen() {
  const router = useRouter();
  const close = useClose('/');
  const wide = useIsWideWeb();
  const s = useThemedStyles(makeStyles);
  // A shared /search?q=... link goes straight to the results, which live on the home page.
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => {
    if (typeof q === 'string' && q.trim()) router.replace({ pathname: '/', params: { q: q.trim().slice(0, 200) } });
  }, [q, router]);

  return (
    <SafeAreaView style={s.screen} edges={Platform.OS === 'web' ? [] : ['top', 'bottom']}>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[s.inner, { paddingHorizontal: wide ? 48 : 16 }]}>
          <SearchBody wide={wide} showDetails onClose={close} onRan={() => router.replace('/')} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    flex: { flex: 1 },
    inner: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1112, alignSelf: 'center' },
  });
