import { Image, StyleSheet, Text, View } from 'react-native';

import { brandMark } from '@/constants/brandMarks';
import { Fonts, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The retailer's logo, keeping its own shape — a round mark stays round, a
 * wide wordmark stays wide, never cropped or squeezed into a square — but
 * sized so every logo covers about the same area as a `size` × `size` square.
 * Sizing by height alone made wide marks (Percival's key, Tiger Mist's
 * wordmark) look far bigger and heavier than the square ones beside them.
 * Tall marks are capped at `size` high so they never outgrow the row. Falls back to the brand's
 * initials in a plain rounded chip when there's no logo on file; the chip
 * only exists for that fallback case; a real logo renders with no background
 * or border of its own, since it's just as likely to be on a transparent
 * background as a white one.
 */
export function BrandMark({ brand, size = 24 }: { brand: string; size?: number }) {
  const s = useThemedStyles(makeStyles);
  const mark = brandMark(brand);
  const initials = brand
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (mark) {
    const { width, height } = markBox(mark.ratio, size);
    return (
      <Image
        source={mark.source}
        style={{ width, height }}
        resizeMode="contain"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    );
  }

  // Decorative — the brand name is always shown as text right next to it.
  return (
    <View
      style={[s.chip, { width: size, height: size, borderRadius: size * 0.3 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text style={[s.initials, { fontSize: size * 0.36 }]} allowFontScaling={false}>
        {initials}
      </Text>
    </View>
  );
}

/** Width/height for a logo of aspect `ratio` (width ÷ height) with the same area as a `size` square. */
export function markBox(ratio: number, size: number): { width: number; height: number } {
  if (ratio <= 1) return { width: Math.round(size * ratio), height: size };
  const height = size / Math.sqrt(ratio);
  return { width: Math.round(height * ratio), height: Math.round(height) };
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    chip: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
      overflow: 'hidden',
    },
    initials: { fontFamily: Fonts.sansBold, color: c.text, letterSpacing: 0.2 },
  });
