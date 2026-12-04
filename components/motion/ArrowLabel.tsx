import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { Dur, Ease, transition } from '@/constants/motion';
import { MAX_CHROME_FONT_SCALE } from '@/constants/theme';

/**
 * A link's words followed by an arrow that slides forward while its card is
 * hovered ("shop women →", "read the story →") — the small nudge that says
 * "this goes somewhere". The parent `Pressable` passes its hover as `active`.
 * The arrow is decoration: screen readers get the parent's label.
 */
export function ArrowLabel({
  children,
  active,
  textStyle,
  style,
  travel = 6,
}: {
  children: string;
  active: boolean;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
  /** How far the arrow slides, in px. */
  travel?: number;
}) {
  return (
    <View style={[s.row, style]}>
      <Text style={textStyle} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {children}
      </Text>
      <Text
        style={[textStyle, transition('transform', Dur.base, Ease.out), active && { transform: [{ translateX: travel }] }]}
        maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
        importantForAccessibility="no"
        aria-hidden>
        →
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
