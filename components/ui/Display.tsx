import { Text, type StyleProp, type TextStyle } from 'react-native';

import { headingLevel } from '@/constants/a11y';
import { Fonts, MAX_CHROME_FONT_SCALE } from '@/constants/theme';

/**
 * Noot — the face the logo is drawn in — only has plain capitals, digits and
 * everyday punctuation. Anything else would drop to the fallback face
 * mid-word, so headings are put into what it can draw: capitals, straight
 * quotes, a hyphen where a middle dot was.
 */
export function nootSafe(text: string): string {
  return text
    .toUpperCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s*·\s*/g, ' - ')
    .replace(/→/g, '')
    .replace(/…/g, '...');
}

/**
 * A big heading in the logo's own face. The site's display voice: page
 * titles, section titles, the large numerals — anything that should feel
 * like it came off the same sign as the SHROO above it.
 *
 * Noot sits high on its line, so the text is nudged down by a tenth of its
 * size; the box you get is the letters, optically centred. Not for prices:
 * the face has no pound sign.
 */
export function Display({
  children,
  size,
  color,
  align = 'left',
  lines,
  header = true,
  leading = 0.92,
  style,
}: {
  children: string;
  size: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** Clip to this many lines. */
  lines?: number;
  /**
   * Announced as a heading to screen readers (off for decoration and
   * numerals). A section heading by default (`<h2>` on the web); pass `1` for
   * the one main title of a page, so a page never has several `<h1>`s.
   */
  header?: boolean | 1 | 2 | 3;
  /** Line height as a multiple of the size — the caps are ~0.78 of it. */
  leading?: number;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      style={[
        {
          fontFamily: Fonts.logo,
          fontSize: size,
          lineHeight: Math.round(size * leading),
          letterSpacing: -size * 0.045,
          paddingTop: Math.round(size * 0.1),
          // Noot's capitals carry a little blank on their left; pull flush-left headings back onto the margin.
          marginLeft: align === 'left' ? -Math.round(size * 0.045) : 0,
          color,
          textAlign: align,
        },
        style,
      ]}
      numberOfLines={lines}
      accessibilityRole={header ? 'header' : undefined}
      {...(header && header !== 1 ? headingLevel(header === true ? 2 : header) : {})}
      maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
      {nootSafe(children)}
    </Text>
  );
}
