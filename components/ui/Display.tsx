import { Text, useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';

import { headingLevel } from '@/constants/a11y';
import { Fonts, MAX_CHROME_FONT_SCALE, TextSize, type TextSizeValue } from '@/constants/theme';

/**
 * Noot — the face the logo is drawn in — only has plain letters, digits and
 * everyday punctuation. Anything else would drop to the fallback face
 * mid-word, so headings are put into what it can draw: straight quotes, a
 * hyphen where a middle dot was. Lower case, like everything Shroo writes.
 */
export function nootSafe(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s*·\s*/g, ' - ')
    .replace(/→/g, '')
    .replace(/…/g, '...');
}

/** The blank either side of a phone page, both together. */
const PHONE_MARGINS = 40;
/** Noot's letters are about this wide, as a share of their size. */
const CAP_WIDTH = 0.6;

/** Whether a large heading fits a window: no word wider than the page, and no more words than its lines hold. */
export function fitsLarge(text: string, windowWidth: number, lines?: number): boolean {
  if (windowWidth <= 0) return true; // the pre-rendered page doesn't know its window yet
  const perLine = Math.floor((windowWidth - PHONE_MARGINS) / (TextSize.large * CAP_WIDTH));
  let used = 1;
  let room = perLine;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word.length > perLine) return false;
    if (word.length > room) {
      used += 1;
      room = perLine;
    }
    room -= word.length + 1;
  }
  return lines === undefined || used <= lines;
}

/**
 * A big heading in the logo's own face. The site's display voice: page
 * titles and section titles — anything that should feel
 * like it came off the same sign as the SHROO above it.
 *
 * Noot sits high on its line, so the text is nudged down by a tenth of its
 * size; the box you get is the letters, optically centred. Not for prices:
 * the face has no pound sign.
 */
export function Display({
  children,
  size: asked,
  color,
  align = 'left',
  lines,
  fit = true,
  header = true,
  leading = 0.92,
  style,
}: {
  children: string;
  size: TextSizeValue;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** Clip to this many lines. */
  lines?: number;
  /** Step a large heading down to medium where it can't fit a phone's width. Off inside a ticker, which has all the room it wants. */
  fit?: boolean;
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
  const { width } = useWindowDimensions();
  const size = fit && asked === TextSize.large && !fitsLarge(children, width, lines) ? TextSize.medium : asked;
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
      {nootSafe(children)
        .split(/(')/)
        .map((part, i) =>
          part === "'" ? (
            // Noot draws its apostrophe for capitals, well above lower case letters: bring it down to them.
            <Text key={i} style={{ position: 'relative', top: Math.round(size * 0.18), marginHorizontal: -Math.round(size * 0.06) }}>
              {part}
            </Text>
          ) : (
            part
          ),
        )}
    </Text>
  );
}
