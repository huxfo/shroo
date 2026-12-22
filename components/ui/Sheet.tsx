import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';

/**
 * The one pop-up. A small white card over a dimmed page, with a title, a
 * cross to close it and whatever the question is: which wardrobe, what name,
 * are you sure. On a wide window it sits in the middle; on a phone it comes
 * up from the bottom, where thumbs are.
 *
 * Tapping the dimmed page, the cross, or Escape closes it. The dimmed area
 * is a sibling of the card, not its parent, so the card's buttons aren't
 * nested inside a button.
 */
export function Sheet({ title, note, onClose, children }: { title: string; note?: string; onClose: () => void; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.backdrop, wide ? s.backdropWide : s.backdropNarrow]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="close" />
        <View
          style={[
            s.card,
            wide ? s.cardWide : [s.cardNarrow, { paddingBottom: insets.bottom + 18 }],
            enter({ opacity: 0, transform: wide ? 'translate3d(0, 14px, 0) scale(0.98)' : 'translate3d(0, 40px, 0)' }, Dur.base, 0, Ease.out),
          ]}>
          <View style={s.head}>
            <View style={s.headWords}>
              <Text style={s.title} numberOfLines={2} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {title}
              </Text>
              {!!note && (
                <Text style={s.note} numberOfLines={2}>
                  {note}
                </Text>
              )}
            </View>
            <Pressable
              hitSlop={10}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="close"
              style={({ hovered }) => [s.close, transition('background-color', Dur.fast), hovered && s.closeHover]}>
              <CloseIcon size={18} color={Brand.red} weight={2.2} />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: c.scrim },
    backdropWide: { alignItems: 'center', justifyContent: 'center', padding: 24 },
    backdropNarrow: { justifyContent: 'flex-end' },
    card: { backgroundColor: c.card, paddingTop: 22, paddingHorizontal: 22, boxShadow: '0 24px 60px rgba(30,27,24,0.26)' },
    cardWide: { width: '100%', maxWidth: 440, maxHeight: '84%', borderRadius: 22, paddingBottom: 22 },
    cardNarrow: { maxHeight: '86%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 14 },
    headWords: { flex: 1, gap: 4 },
    title: { fontFamily: Fonts.display, fontSize: TextSize.medium, lineHeight: 33, color: c.text },
    note: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textDim },
    close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft, ...web({ cursor: 'pointer' }) },
    closeHover: { backgroundColor: c.bgSunk },
  });
