import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertIcon, OfflineIcon, RefreshIcon, SearchIcon } from '@/components/icons/ShrooIcons';
import { devErrorDetail } from '@/constants/errorReporting';
import { Dur, transition, web } from '@/constants/motion';
import { Fonts, TextSize } from '@/constants/theme';

/**
 * The one branded "something's wrong" surface — used by the global error
 * boundary, per-route boundaries and the catalog-unavailable state.
 *
 * Self-contained on purpose: it must render even when the failure is a provider
 * or the theme context itself, so it can't call `useTheme()`. The palette is the
 * app's light theme, inlined (see `constants/theme.ts`). Lowercase, plain-spoken
 * copy — same voice as the rest of the app.
 *
 * It NEVER shows a stack trace or a raw error message to users. The optional
 * `error` prop is rendered only in development, only as `Name: message`.
 */

// From `constants/theme.ts` `light` — kept in sync by hand so this screen has no
// dependency that could itself be the thing that failed.
const C = {
  bg: '#F4F1EC',
  card: '#FFFFFF',
  text: '#1E1B18',
  textDim: '#6B645D',
  textFaint: '#7E7466',
  line: 'rgba(30,27,24,0.10)',
  lineStrong: 'rgba(30,27,24,0.28)',
  primary: '#C8242B',
  onPrimary: '#FBF3E7',
  accentSoft: '#F5E1DF',
};

const FONTS = {
  display: Fonts.display,
  sans: Fonts.sans,
  sansMed: Fonts.sansMedium,
  sansSemi: Fonts.sansSemi,
  sansBold: Fonts.sansBold,
};

type Variant = 'error' | 'offline' | 'notFound';

const PRESET: Record<Variant, { icon: (color: string) => ReactNode; title: string; message: string }> = {
  error: {
    icon: (color) => <AlertIcon size={30} color={color} />,
    title: 'something went sideways',
    message: 'that screen hit a snag. it’s not you, try again, and if it keeps happening, restart the app.',
  },
  offline: {
    icon: (color) => <OfflineIcon size={30} color={color} />,
    title: 'can’t load right now',
    message: 'shroo couldn’t reach the catalogue. check your connection and give it another go.',
  },
  notFound: {
    icon: (color) => <SearchIcon size={30} color={color} />,
    title: 'we can’t find this',
    message: 'it may have sold out or been pulled from the shops we track since it was saved or shared.',
  },
};

export function ErrorScreen({
  variant = 'error',
  title,
  message,
  icon,
  onRetry,
  retryLabel = 'try again',
  onHome,
  homeLabel = 'back to discover',
  error,
}: {
  variant?: Variant;
  title?: string;
  message?: string;
  /** A different symbol for the badge — one of the Shroo icons, given the badge's red. */
  icon?: (color: string) => ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  onHome?: () => void;
  homeLabel?: string;
  error?: unknown;
}) {
  const preset = PRESET[variant];
  const detail = devErrorDetail(error);

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        <View style={s.badge} importantForAccessibility="no">
          {(icon ?? preset.icon)(C.primary)}
        </View>

        <Text style={s.title} accessibilityRole="header">
          {title ?? preset.title}
        </Text>
        <Text style={s.message}>{message ?? preset.message}</Text>

        {!!onRetry && (
          <Pressable
            style={({ hovered, pressed }) => [s.primaryBtn, transition('transform, box-shadow', Dur.fast), hovered && s.primaryBtnHover, pressed && s.btnPressed]}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={retryLabel}>
            <RefreshIcon size={17} color={C.onPrimary} weight={2.2} />
            <Text style={s.primaryBtnText}>{retryLabel}</Text>
          </Pressable>
        )}
        {!!onHome && (
          <Pressable
            style={({ hovered, pressed }) => [s.ghostBtn, transition('border-color, background-color', Dur.fast), hovered && s.ghostBtnHover, pressed && s.btnPressed]}
            onPress={onHome}
            accessibilityRole="button"
            accessibilityLabel={homeLabel}>
            <Text style={s.ghostBtnText}>{homeLabel}</Text>
          </Pressable>
        )}

        {!!detail && (
          <View style={s.devBox}>
            <Text style={s.devLabel}>dev detail</Text>
            <Text style={s.devText} selectable>
              {detail}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  badge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: { fontFamily: FONTS.display, fontSize: TextSize.medium, lineHeight: 32, letterSpacing: -0.5, color: C.text, textAlign: 'center', maxWidth: 520 },
  message: {
    fontFamily: FONTS.sansMed,
    fontSize: TextSize.small,
    lineHeight: 21,
    color: C.textDim,
    textAlign: 'center',
    maxWidth: 400,
    marginBottom: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    gap: 10,
    minWidth: 200,
    height: 52,
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    ...web({ cursor: 'pointer' }),
  },
  primaryBtnHover: { transform: [{ translateY: -2 }], boxShadow: '0 10px 24px rgba(187,38,43,0.28)' },
  btnPressed: { transform: [{ scale: 0.97 }] },
  primaryBtnText: { fontFamily: FONTS.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: C.onPrimary },
  ghostBtn: {
    minWidth: 200,
    height: 48,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: C.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    ...web({ cursor: 'pointer' }),
  },
  ghostBtnHover: { borderColor: C.primary, backgroundColor: C.accentSoft },
  ghostBtnText: { fontFamily: FONTS.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: C.text },
  devBox: {
    marginTop: 20,
    padding: 14,
    borderRadius: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    maxWidth: 400,
    gap: 4,
  },
  devLabel: {
    fontFamily: FONTS.sansSemi,
    fontSize: TextSize.small,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: C.textFaint,
  },
  devText: { fontFamily: 'Courier', fontSize: TextSize.small, color: C.textDim, lineHeight: 19 },
});
