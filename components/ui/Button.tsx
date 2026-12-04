import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

type Variant = 'primary' | 'outline' | 'quiet' | 'onRed';

/**
 * The one button. Four looks, same behaviour everywhere, so nobody has to
 * learn a second kind:
 *
 *   - `primary`  red, off-white words — the thing to do on this screen;
 *   - `outline`  off-white with a red edge — the second thing;
 *   - `quiet`    words only — everything else;
 *   - `onRed`    off-white, red words — for the red blocks.
 *
 * It lifts a little under the pointer, sinks when pressed, and (with
 * `arrow`) its arrow slides forward: "this goes somewhere". `icon` leads the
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
  const height = size === 'lg' ? 58 : size === 'sm' ? 38 : 48;
  const fontSize = size === 'lg' ? 15 : size === 'sm' ? 12 : 13.5;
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
        { height, paddingHorizontal: size === 'lg' ? 30 : size === 'sm' ? 16 : 22, alignSelf: full ? 'stretch' : 'flex-start' },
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
            <Text style={[s.label, { fontSize, color }, transition('color', Dur.base)]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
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
  if (variant === 'outline') return hovered ? Brand.offWhite : Brand.red;
  return Brand.red;
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: 'transparent',
      ...transition('transform, background-color, border-color, box-shadow, opacity', Dur.base, Ease.out),
      ...web({ cursor: 'pointer', userSelect: 'none' }),
    },
    label: { fontFamily: Fonts.sansBold, letterSpacing: 1.2, textTransform: 'uppercase' },
    arrowGo: { transform: [{ translateX: 5 }] },
    pressed: { transform: [{ scale: 0.97 }] },
    disabled: { opacity: 0.45, ...web({ cursor: 'not-allowed' }) },

    primary: { backgroundColor: Brand.red, borderColor: Brand.red },
    primaryHover: { transform: [{ translateY: -2 }], boxShadow: '0 12px 28px rgba(200, 36, 43, 0.32)' },
    outline: { backgroundColor: 'transparent', borderColor: Brand.red },
    outlineHover: { backgroundColor: Brand.red, transform: [{ translateY: -2 }] },
    quiet: { backgroundColor: 'transparent' },
    quietHover: { backgroundColor: c.accentSoft },
    onRed: { backgroundColor: Brand.offWhite, borderColor: Brand.offWhite },
    onRedHover: { transform: [{ translateY: -2 }], boxShadow: '0 12px 28px rgba(60, 8, 10, 0.35)' },
  });
