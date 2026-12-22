import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon, UndoIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, enter, play, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize } from '@/constants/theme';
import { UNDO_MS, useWardrobe } from '@/contexts/WardrobeContext';

/** The line along the bottom of the bar, running out with the time left to undo. */
const DRAIN = { '0%': { transform: 'scaleX(1)' }, '100%': { transform: 'scaleX(0)' } };

/**
 * Transient "undo" bar for wardrobe removals (an item or a whole section).
 * Auto-dismisses; recoverable while it's showing. Mounted on both wardrobe
 * screens — the pending action lives in the context so it survives navigation.
 *
 * A red pill that rises from the bottom of the screen: what just happened,
 * one obvious "undo", and a thin line that runs out as the chance does.
 */
export function WardrobeUndoBar({ raised }: { raised?: boolean }) {
  const insets = useSafeAreaInsets();
  const { pendingUndo, undoLast, clearUndo } = useWardrobe();

  if (!pendingUndo) return null;

  return (
    <View style={[s.wrap, { paddingBottom: insets.bottom + 16 + (raised ? 64 : 0) }]} pointerEvents="box-none">
      {/* Keyed on the action, so a second removal restarts the rise and the line. */}
      <View key={pendingUndo.nonce} style={[s.bar, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.base, 0, Ease.spring)]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={s.label} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {pendingUndo.label}
        </Text>
        <Pressable
          onPress={undoLast}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`undo: ${pendingUndo.label}`}
          style={({ hovered, pressed }) => [s.undo, transition('transform', Dur.fast, Ease.out), hovered && s.undoHover, pressed && s.undoPressed]}>
          <UndoIcon size={15} color={Brand.red} weight={2.4} />
          <Text style={s.undoText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            undo
          </Text>
        </Pressable>
        <Pressable onPress={clearUndo} hitSlop={12} style={s.dismiss} accessibilityRole="button" accessibilityLabel="dismiss">
          <CloseIcon size={16} color={Brand.offWhite} weight={2.2} />
        </Pressable>
        <View style={s.track} pointerEvents="none">
          <View style={[s.line, play(DRAIN, UNDO_MS, 'linear')]} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, zIndex: 30, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 520,
    height: 54,
    paddingLeft: 22,
    paddingRight: 8,
    borderRadius: 27,
    backgroundColor: Brand.red,
    overflow: 'hidden',
    boxShadow: '0 12px 30px rgba(200,36,43,0.32)',
  },
  label: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: Brand.offWhite },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: Brand.offWhite, ...web({ cursor: 'pointer' }) },
  undoHover: { transform: [{ scale: 1.05 }] },
  undoPressed: { transform: [{ scale: 0.95 }] },
  undoText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.5, color: Brand.red, textTransform: 'uppercase' },
  dismiss: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
  line: { flex: 1, backgroundColor: Brand.offWhite, opacity: 0.7, ...web({ transformOrigin: 'left center' }) },
});
