import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CheckIcon, CloseIcon } from '@/components/icons/ShrooIcons';
import { SiteFooter } from '@/components/SiteFooter';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { Dur, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/**
 * The way out of a page that opened over another one: back to where you
 * were — or, if the page was opened cold (a link, a refresh on the website),
 * to somewhere sensible instead of nowhere.
 */
export function useClose(fallback: Href = '/profile') {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}

/**
 * The frame every "side" page shares — your fit, the account page, adding a
 * piece: the small red line, the big title in the logo's face, one round
 * button to leave by (a cross, or a tick where everything has already been
 * saved), then the page itself. In the app these slide up as sheets; on the
 * website they sit under the site's header and end in its footer like any
 * other page.
 */
export function SheetPage({
  kicker,
  title,
  intro,
  close = 'close',
  onClose,
  width = 1240,
  children,
}: {
  kicker: string;
  title: string;
  /** A line or two under the title saying what the page is for. */
  intro?: string;
  /** `done` shows a tick: there's nothing to lose by leaving. */
  close?: 'close' | 'done';
  onClose?: () => void;
  /** How wide the page's content may grow. */
  width?: number;
  children: ReactNode;
}) {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const back = useClose();
  const leave = onClose ?? back;
  const Mark = close === 'done' ? CheckIcon : CloseIcon;

  return (
    <SafeAreaView style={s.screen} edges={Platform.OS === 'web' ? [] : ['top', 'bottom']}>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* No "dismiss on drag" on the website: there it would take the cursor out of a box the moment the page scrolled — including the scroll the browser does to bring that box into view. */}
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}>
          <View style={[s.page, { maxWidth: width, paddingHorizontal: wide ? 48 : 20, paddingTop: wide ? 56 : 28 }]}>
            <View style={[s.head, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)]}>
              <View style={s.headText}>
                <Kicker>{kicker}</Kicker>
                <Display size={TextSize.large} color={Brand.red} style={s.title}>
                  {title}
                </Display>
              </View>
              <Pressable
                onPress={leave}
                hitSlop={10}
                style={({ hovered, pressed }) => [s.close, transition('background-color, transform', Dur.fast), hovered && s.closeHover, pressed && s.closePressed]}
                accessibilityRole="button"
                accessibilityLabel={close === 'done' ? 'done, close' : 'close'}>
                {({ hovered }) => <Mark size={22} color={hovered ? Brand.offWhite : Brand.red} weight={2.2} />}
              </Pressable>
            </View>
            {!!intro && <Text style={[s.intro, wide && s.introWide]}>{intro}</Text>}
            {children}
          </View>
          {Platform.OS === 'web' && <SiteFooter />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    flex: { flex: 1 },
    scroll: { flexGrow: 1 },
    page: { width: '100%', alignSelf: 'center', paddingBottom: 72 },
    head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
    headText: { flex: 1, minWidth: 0 },
    title: { marginTop: 10 },
    close: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    closeHover: { backgroundColor: Brand.red },
    closePressed: { transform: [{ scale: 0.92 }] },
    intro: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 14 },
    introWide: { fontSize: TextSize.small, lineHeight: 21, maxWidth: 720, marginTop: 18 },
  });
