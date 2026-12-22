import { Pressable, StyleSheet, Text } from 'react-native';

import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** Every choice in a row is at least this wide, so rows of sizes stand in columns. */
const CELL = 56;

/**
 * One choice out of a row: a plain word, black until it's the one chosen,
 * then bold and red. No box, no tick; a finger's height all the same.
 */
export function FilterChip({ label, on, onPress, accessibilityLabel }: { label: string; on: boolean; onPress: () => void; /** What a screen reader says, when the bare label needs its context ("height tall"). */ accessibilityLabel?: string }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable style={s.cell} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={accessibilityLabel ?? label}>
      {({ hovered }) => (
        <Text style={[s.word, transition('color', Dur.fast), hovered && s.red, on && s.on]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    cell: { minWidth: CELL, minHeight: 44, paddingRight: 20, justifyContent: 'center', ...web({ cursor: 'pointer', userSelect: 'none' }) },
    word: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    red: { color: Brand.red },
    on: { fontFamily: Fonts.sansBold, color: Brand.red },
  });
