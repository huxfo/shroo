import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

type Variant = 'primary' | 'outline' | 'quiet' | 'onRed';

/**
 * The one button. Four looks, same behaviour everywhere, so nobody has to
 * learn a second kind:
 *
 *   - `primary`  red, white words — the thing to do on this screen;
 *   - `outline`  white with a black edge — the second thing;
 *   - `quiet`    words only — everything else;
 *   - `onRed`    white, red words — for the red blocks.
 *
 * A plain square block with its words set flush left. With `arrow` its arrow
 * slides forward under the pointer: "this goes somewhere". `icon` leads the
 * label; pass a function to colour it to match the label.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  arrow = false,
  icon,
  trailing,
  disabled = false,
  full = false,
  role = 'button',
  accessibilityLabel,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  arrow?: boolean;
  icon?: (color: string) => ReactNode;
  /** Something after the label instead of the arrow (an "opens the shop" mark, say). */
  trailing?: (color: string) => ReactNode;
  disabled?: boolean;
  /** Stretch to the parent's width. */
  full?: boolean;
  role?: 'button' | 'link';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useThemedStyles(makeStyles);
  const height = size === 'lg' ? 60 : size === 'sm' ? 38 : 48;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ hovered, pressed }) => [
        s.base,
        { height, paddingHorizontal: size === 'lg' ? 18 : size === 'sm' ? 12 : 18, alignSelf: full ? 'stretch' : 'flex-start' },
        s[variant],
        hovered && !disabled && s[`${variant}Hover`],
        pressed && !disabled && s.pressed,
        disabled && s.disabled,
        style,
      ]}>
      {({ hovered }) => {
        const color = textColor(variant, hovered && !disabled);
        return (
          <>
            {icon?.(color)}
            <Text style={[s.label, { color }, transition('color', Dur.base)]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {label}
            </Text>
            {trailing?.(color)}
            {arrow && (
              <View style={[transition('transform', Dur.base, Ease.out), hovered && !disabled && s.arrowGo]}>
                <ArrowIcon size={size === 'sm' ? 15 : 18} color={color} weight={2} />
              </View>
            )}
          </>
        );
      }}
    </Pressable>
  );
}

function textColor(variant: Variant, hovered: boolean): string {
  if (variant === 'primary') return Brand.offWhite;
  if (variant === 'onRed') return Brand.red;
  if (variant === 'outline') return hovered ? Brand.offWhite : Brand.ink;
  return hovered ? Brand.red : Brand.ink;
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 10,
      borderWidth: 2,
      borderColor: 'transparent',
      ...transition('transform, background-color, border-color, box-shadow, opacity', Dur.base, Ease.out),
      ...web({ cursor: 'pointer', userSelect: 'none' }),
    },
    label: { fontFamily: Fonts.sansBold, fontSize: TextSize.small },
    arrowGo: { transform: [{ translateX: 5 }] },
    pressed: { opacity: 0.8 },
    disabled: { opacity: 0.45, ...web({ cursor: 'not-allowed' }) },

    primary: { backgroundColor: Brand.red, borderColor: Brand.red },
    primaryHover: { backgroundColor: Brand.ink, borderColor: Brand.ink },
    outline: { backgroundColor: c.bg, borderColor: Brand.ink },
    outlineHover: { backgroundColor: Brand.ink },
    quiet: { backgroundColor: 'transparent' },
    quietHover: { backgroundColor: 'transparent' },
    onRed: { backgroundColor: Brand.offWhite, borderColor: Brand.offWhite },
    onRedHover: { opacity: 0.9 },
  });
