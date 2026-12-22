import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A sort / filter / category chip — Shroo red when on. Used by search results
 * and the shop pages.
 *
 * `toggle` is for the chips that switch something on and off ("on sale"):
 * they grow a tick when on, so it reads as ticked rather than as "the one
 * picked out of a row". `count` is a small number after the label.
 */
export function FilterChip({
  label,
  on,
  onPress,
  toggle = false,
  count,
  accessibilityLabel,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  toggle?: boolean;
  count?: number;
  /** What a screen reader says, when the bare label needs its context ("height tall"). */
  accessibilityLabel?: string;
}) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      style={({ hovered, pressed }) => [s.chip, transition('background-color, border-color, transform', Dur.fast), on && s.chipOn, hovered && !on && s.chipHover, pressed && s.chipPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={accessibilityLabel ?? label}>
      {({ hovered }) => (
        <>
          {toggle && on && (
            <View style={enter({ opacity: 0, transform: 'scale(0.4)' }, Dur.base, 0, Ease.spring)}>
              <CheckIcon size={14} color={Brand.offWhite} weight={2.6} />
            </View>
          )}
          <Text style={[s.chipText, transition('color', Dur.fast), hovered && !on && s.chipTextHover, on && s.chipTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
            {label}
          </Text>
          {count !== undefined && (
            <Text style={[s.count, on && s.countOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
              {count.toLocaleString('en-GB')}
            </Text>
          )}
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 15,
      height: 38,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      backgroundColor: c.bg,
      ...web({ cursor: 'pointer', userSelect: 'none' }),
    },
    chipOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    chipHover: { borderColor: Brand.red },
    chipPressed: { transform: [{ scale: 0.96 }] },
    chipText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    chipTextHover: { color: Brand.red },
    chipTextOn: { fontFamily: Fonts.sansBold, color: Brand.offWhite },
    count: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint },
    countOn: { color: Brand.offWhite, opacity: 0.8 },
  });
