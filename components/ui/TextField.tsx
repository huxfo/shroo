import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The one text box: a small spaced-out name above an off-white pill that
 * goes red-edged while you're in it, with an optional line of help below.
 * `tall` is the several-lines version (a note, a bio). `lead` and `trail`
 * sit inside the pill either side of the words — an "@", a unit, a
 * show-password button.
 */
export function TextField({
  label,
  labelId,
  hint,
  error,
  lead,
  trail,
  tall = false,
  inputRef,
  style,
  onFocus,
  onBlur,
  ...input
}: Omit<TextInputProps, 'style'> & {
  label?: string;
  /** Ties the visible name to the box for screen readers on the website. */
  labelId?: string;
  hint?: string;
  /** Replaces the hint, in red, when something's wrong with what was typed. */
  error?: string;
  lead?: ReactNode;
  trail?: ReactNode;
  tall?: boolean;
  inputRef?: Ref<TextInput>;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [focused, setFocused] = useState(false);
  const note = error ?? hint;

  return (
    <View style={style}>
      {!!label && (
        <Text style={[s.label, transition('color', Dur.fast), focused && s.labelOn]} nativeID={labelId} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {label}
        </Text>
      )}
      <View style={[s.field, tall && s.fieldTall, transition('border-color, box-shadow', Dur.base), (focused || !!error) && s.fieldOn]}>
        {lead}
        <TextInput
          ref={inputRef}
          placeholderTextColor={c.textFaint}
          multiline={tall}
          aria-labelledby={labelId}
          {...input}
          style={[s.input, tall && s.inputTall, web({ outlineStyle: 'none' })]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {trail}
      </View>
      {!!note && (
        <Text style={[s.hint, !!error && s.hintBad]} accessibilityLiveRegion={error ? 'polite' : 'none'}>
          {note}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    label: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.textDim, marginBottom: 10 },
    labelOn: { color: Brand.red },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 48,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: c.bg,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
    },
    fieldTall: { height: 'auto', minHeight: 96, alignItems: 'flex-start', paddingVertical: 14, borderRadius: 18 },
    fieldOn: { borderColor: Brand.red, boxShadow: '0 8px 24px rgba(187,38,43,0.14)' },
    input: { flex: 1, minWidth: 0, height: '100%', fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    inputTall: { minHeight: 66, textAlignVertical: 'top', fontFamily: Fonts.sansMedium, lineHeight: 22 },
    hint: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textFaint, marginTop: 8 },
    hintBad: { color: Brand.red },
  });
