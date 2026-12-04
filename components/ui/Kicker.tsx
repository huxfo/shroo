import { Text, type StyleProp, type TextStyle } from 'react-native';

import { Brand, Fonts, MAX_CHROME_FONT_SCALE } from '@/constants/theme';

/**
 * The small spaced-out line above a heading ("NEW IN", "THE EDIT") — red on
 * off-white by default; pass `color` on red or on a photo.
 */
export function Kicker({ children, color = Brand.red, style }: { children: string; color?: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[{ fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 3, color, textTransform: 'uppercase' }, style]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
      {children}
    </Text>
  );
}
