import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  bg: '#FFFFFF',
  card: '#FFFFFF',
  text: '#1E1B18',
  textDim: '#6B645D',
  textFaint: '#7E7466',
  line: 'rgba(30,27,24,0.10)',
  primary: '#C8242B',
  onPrimary: '#FFFFFF',
};

const FONTS = {
  display: Fonts.display,
  sans: Fonts.sans,
  sansMed: Fonts.sansMedium,
  sansSemi: Fonts.sansSemi,
  sansBold: Fonts.sansBold,
};

type Variant = 'error' | 'offline' | 'notFound';

const PRESET: Record<Variant, { title: string; message: string }> = {
  error: {
    title: 'something went sideways',
    message: 'that screen hit a snag. it’s not you, try again, and if it keeps happening, restart the app.',
  },
  offline: {
    title: 'can’t load right now',
    message: 'shroo couldn’t reach the catalogue. check your connection and give it another go.',
  },
  notFound: {
    title: 'we can’t find this',
    message: 'it may have sold out or been pulled from the shops we track since it was saved or shared.',
  },
};

export function ErrorScreen({
  variant = 'error',
  title,
  message,
  onRetry,
  retryLabel = 'try again',
  onHome,
  homeLabel = 'back to discover',
  error,
}: {
  variant?: Variant;
  title?: string;
  message?: string;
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
        <Text style={s.title} accessibilityRole="header">
          {title ?? preset.title}
        </Text>
        <Text style={s.message}>{message ?? preset.message}</Text>

        {!!onRetry && (
          <Pressable
            style={({ hovered, pressed }) => [s.primaryBtn, transition('background-color', Dur.fast), hovered && s.primaryBtnHover, pressed && s.btnPressed]}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={retryLabel}>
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
  content: { flexGrow: 1, padding: 20, paddingTop: 40, gap: 20 },
  title: { fontFamily: FONTS.display, fontSize: TextSize.medium, lineHeight: 30, letterSpacing: -0.5, color: C.text, maxWidth: 453 },
  message: {
    fontFamily: FONTS.sansMed,
    fontSize: TextSize.small,
    lineHeight: 20,
    color: C.text,
    maxWidth: 453,
    marginBottom: 20,
  },
  primaryBtn: {
    width: '100%',
    maxWidth: 453,
    height: 60,
    paddingHorizontal: 20,
    backgroundColor: C.primary,
    justifyContent: 'center',
    ...web({ cursor: 'pointer' }),
  },
  primaryBtnHover: { backgroundColor: C.text },
  btnPressed: { opacity: 0.8 },
  primaryBtnText: { fontFamily: FONTS.sansBold, fontSize: TextSize.small, color: C.onPrimary },
  ghostBtn: {
    width: '100%',
    maxWidth: 453,
    height: 60,
    paddingHorizontal: 18,
    borderWidth: 2,
    borderColor: C.text,
    justifyContent: 'center',
    ...web({ cursor: 'pointer' }),
  },
  ghostBtnHover: { borderColor: C.primary },
  ghostBtnText: { fontFamily: FONTS.sansBold, fontSize: TextSize.small, color: C.text },
  devBox: {
    marginTop: 20,
    padding: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    maxWidth: 400,
    gap: 4,
  },
  devLabel: {
    fontFamily: FONTS.sansMed,
    fontSize: TextSize.small,
    
    color: C.textFaint,
  },
  devText: { fontFamily: 'Courier', fontSize: TextSize.small, color: C.textDim, lineHeight: 19 },
});
