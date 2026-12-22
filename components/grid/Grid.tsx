import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { headingLevel } from '@/constants/a11y';
import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize } from '@/constants/theme';

/**
 * The grid every page hangs on (Sam, Dec 2026, after The Vignelli Canon):
 * six columns on a wide window and two on a phone, with one measure, 20px,
 * for the page margins, the space between columns and the line of text.
 *
 * Text hangs from black rules: 2px above a section, 1px between the rows of
 * a list. Everything is set flush left, and white space separates things
 * instead of boxes. Two sizes of type on a page, told apart by weight.
 *
 *   <Row>
 *     <Col span={2} rule><Words bold>just in</Words></Col>
 *     <Col span={4} />            // left empty on purpose
 *   </Row>
 */
export const GUTTER = 20;
export const LINE = 20;
/** Between one section of a page and the next. */
export const sectionGap = (wide: boolean) => (wide ? 120 : 80);

export const Ink = createContext<string>(Brand.ink);

/** A row of columns, inside the page's margins. Spans add up to the row's columns; `flush` for a row already inside another. */
export function Row({ children, flush = false, ink, style }: { children: ReactNode; flush?: boolean; /** The colour of its rules and words. */ ink?: string; style?: StyleProp<ViewStyle> }) {
  const inherited = useContext(Ink);
  return (
    <Ink.Provider value={ink ?? inherited}>
      <View style={[s.row, !flush && s.margins, style]}>{children}</View>
    </Ink.Provider>
  );
}

/**
 * Some of a row's columns. The basis holds the gutters it spans and the rest
 * is shared out by column, so columns line up from row to row at any width
 * without measuring anything.
 */
export function Col({ span = 1, rule, on = false, children, style }: { span?: number; rule?: boolean | 'thin'; /** Its rule in red: this is where you are. */ on?: boolean; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ink = useContext(Ink);
  return (
    <View
      style={[
        { flexGrow: span, flexShrink: 1, flexBasis: (span - 1) * GUTTER, minWidth: 0 },
        !!rule && { borderTopWidth: rule === 'thin' ? 1 : 2, borderTopColor: on ? Brand.red : ink, paddingTop: 10 },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Text at the reading size. */
export function Words({ children, bold = false, red = false, dim = false, header, lines, style, label }: { children: ReactNode; bold?: boolean; red?: boolean; dim?: boolean; /** A section heading, at this level. */ header?: 2 | 3; lines?: number; style?: StyleProp<TextStyle>; label?: string }) {
  const ink = useContext(Ink);
  return (
    <Text
      style={[s.words, { color: red ? Brand.red : dim ? '#6B645D' : ink }, bold && s.bold, style]}
      numberOfLines={lines}
      accessibilityLabel={label}
      accessibilityRole={header ? 'header' : undefined}
      {...(header ? headingLevel(header) : {})}>
      {children}
    </Text>
  );
}

/** A word you can press: no box, no arrow. Bold red when it's the one selected. */
export function WordLink({
  children,
  onPress,
  on = false,
  bold = false,
  strike = false,
  tall = false,
  disabled = false,
  role = 'link',
  label,
  hint,
  expanded,
  style,
}: {
  children: string;
  onPress: () => void;
  on?: boolean;
  bold?: boolean;
  strike?: boolean;
  /** A finger's height, for lists on a phone. */
  tall?: boolean;
  disabled?: boolean;
  role?: 'link' | 'button' | 'radio' | 'checkbox';
  label?: string;
  hint?: string;
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const ink = useContext(Ink);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={tall ? undefined : 4}
      accessibilityRole={role}
      accessibilityLabel={label ?? children}
      accessibilityHint={hint}
      accessibilityState={{ ...(role === 'checkbox' || role === 'radio' ? { checked: on } : role === 'link' ? { selected: on } : {}), ...(expanded === undefined ? {} : { expanded }), ...(disabled ? { disabled } : {}) }}
      style={[s.link, tall && s.tall, !disabled && web({ cursor: 'pointer' }), style]}>
      {({ hovered }) => (
        <Text
          style={[s.words, transition('color', Dur.fast), { color: ink }, (bold || on) && s.bold, on && s.red, hovered && !disabled && (ink === Brand.ink ? s.red : s.under), strike && s.strike]}
          maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {children}
        </Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: GUTTER },
  margins: { paddingHorizontal: GUTTER },
  words: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: LINE },
  bold: { fontFamily: Fonts.sansBold },
  red: { color: Brand.red },
  under: { textDecorationLine: 'underline' },
  strike: { textDecorationLine: 'line-through', color: '#7E7466' },
  link: { alignSelf: 'flex-start' },
  tall: { minHeight: 44, justifyContent: 'center', alignSelf: 'stretch' },
});
