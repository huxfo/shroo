import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SiteFooter } from '@/components/SiteFooter';
import { LogoBar } from '@/components/web/LogoBar';
import { type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The chrome for the pre-launch page (`LandingPage`): the centred logo bar,
 * the page in a narrow column, and the site footer. The housekeeping pages
 * the footer links to — privacy, contact, about and the rest — have the
 * site's full header and a frame of their own (`InfoShell`).
 */
export function WebPageShell({ children, showBack = true }: { children: ReactNode; showBack?: boolean }) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();

  return (
    <View style={s.screen}>
      <LogoBar
        onPress={() => router.dismissTo('/')}
        onBack={showBack ? () => (router.canGoBack() ? router.back() : router.replace('/')) : undefined}
      />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.body}>{children}</View>
        <SiteFooter />
      </ScrollView>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 48, paddingBottom: 56, maxWidth: 640, width: '100%', alignSelf: 'center' },
  });
