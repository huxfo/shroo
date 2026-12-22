import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertIcon, InfoIcon } from '@/components/icons/ShrooIcons';
import { Dur, enter, transition, web } from '@/constants/motion';
import { useStorageHealth } from '@/constants/storage';
import { Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The user-visible recovery path. Shows when a persisted store couldn't be read
 * (hard) or had to be partially repaired (soft). "Start fresh" clears the broken
 * data (kept as a `.corrupt` backup) and resets that section to defaults.
 * Mounted once in the root layout.
 */
export function StorageNotice() {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const health = useStorageHealth();
  const [dismissed, setDismissed] = useState('');
  const [busy, setBusy] = useState(false);

  const problems = health.filter((h) => h.failure || h.repaired);
  const failed = problems.filter((h) => h.failure);
  const signature = problems
    .map((h) => `${h.key}:${h.failure ? 'f' : 'r'}`)
    .sort()
    .join('|');

  // Dismissing remembers exactly which problems were showing, so a new or
  // changed one brings the notice straight back.
  if (!problems.length || dismissed === signature) return null;

  const hard = failed.length > 0;
  const labels = (hard ? failed : problems).map((h) => h.label).join(', ');

  const startFresh = async () => {
    setBusy(true);
    for (const h of failed) {
      try {
        await h.reset?.();
      } catch {
        /* reset logs its own failure */
      }
    }
    setBusy(false);
  };

  return (
    <View style={[s.wrap, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
      <View style={[s.card, enter({ opacity: 0, transform: 'translate3d(0, -12px, 0)' }, Dur.slow)]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={[s.disc, hard && s.discHard]}>{hard ? <AlertIcon size={19} color={c.onPrimary} /> : <InfoIcon size={19} color={c.primary} />}</View>
        <View style={s.body}>
          <Text style={s.title}>
            {hard ? `couldn’t load your ${labels}` : `some saved ${labels} data couldn’t be restored`}
          </Text>
          <Text style={s.sub}>
            {hard
              ? 'the unreadable data is backed up on this device. you can start these sections fresh, or leave it and try again later.'
              : 'the rest was kept, nothing else you need to do.'}
          </Text>
          <View style={s.actions}>
            {hard && (
              <Pressable
                style={({ hovered }) => [s.primaryBtn, transition('opacity', Dur.fast), hovered && s.primaryBtnHover, busy && s.btnOff]}
                disabled={busy}
                onPress={startFresh}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                accessibilityLabel={`start fresh, clears the unreadable ${labels} data`}>
                <Text style={s.primaryBtnText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>{busy ? 'working…' : 'start fresh'}</Text>
              </Pressable>
            )}
            <Pressable
              style={({ hovered }) => [s.ghostBtn, transition('border-color', Dur.fast), hovered && s.ghostBtnHover]}
              hitSlop={8}
              onPress={() => setDismissed(signature)}
              accessibilityRole="button"
              accessibilityLabel={hard ? 'dismiss for now' : 'dismiss'}>
              <Text style={s.ghostBtnText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>{hard ? 'later' : 'ok'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, zIndex: 40, alignItems: 'center' },
    card: {
      flexDirection: 'row',
      gap: 14,
      width: '100%',
      maxWidth: 560,
      padding: 16,
      borderRadius: 22,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.line,
      boxShadow: '0 18px 44px rgba(30,27,24,0.18)',
    },
    disc: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    discHard: { backgroundColor: c.primary },
    body: { flex: 1, gap: 4 },
    title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 19, color: c.text },
    sub: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, lineHeight: 20 },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
    primaryBtn: {
      paddingHorizontal: 18,
      height: 38,
      borderRadius: 999,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      ...web({ cursor: 'pointer' }),
    },
    primaryBtnHover: { opacity: 0.9 },
    primaryBtnText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.onPrimary },
    btnOff: { opacity: 0.5 },
    ghostBtn: {
      paddingHorizontal: 18,
      height: 38,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
      ...web({ cursor: 'pointer' }),
    },
    ghostBtnHover: { borderColor: c.primary },
    ghostBtnText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.text },
  });
