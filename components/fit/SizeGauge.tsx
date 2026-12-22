import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { YOUR_SIZE_FILL, YOUR_SIZE_LABEL, type YourSizeLevel } from '@/constants/fit/yourSize';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The little "your size" dial: a half-circle that's full when your exact size
 * is listed and in stock, half when only a size next to yours is, and empty
 * when yours is sold out. It measures the shop's size list and stock, nothing
 * else (`constants/fit/yourSize.ts`).
 */
export function SizeDial({ level, size = 22, track }: { level: YourSizeLevel; size?: number; track: string }) {
  const fill = YOUR_SIZE_FILL[level];
  const r = 9;
  const cx = 12;
  const cy = 12.5;
  // The arc runs from the left (180°) over the top to the right (0°).
  const at = (f: number) => {
    const a = Math.PI * (1 - f);
    return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
  };
  const start = at(0);
  const end = at(1);
  const tip = at(Math.max(0.06, fill));
  const needle = { x: cx + (tip.x - cx) * 0.72, y: cy + (tip.y - cy) * 0.72 };
  return (
    <Svg width={size} height={(size * 15) / 24} viewBox="0 0 24 15" fill="none" aria-hidden>
      <Path d={`M${start.x} ${start.y} A${r} ${r} 0 0 1 ${end.x} ${end.y}`} stroke={track} strokeWidth={3} strokeLinecap="round" />
      {fill > 0 && <Path d={`M${start.x} ${start.y} A${r} ${r} 0 0 1 ${tip.x} ${tip.y}`} stroke={Brand.red} strokeWidth={3} strokeLinecap="round" />}
      <Path d={`M${cx} ${cy} L${needle.x} ${needle.y}`} stroke={level === 'no' ? track : Brand.red} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={cx} cy={cy} r={1.7} fill={level === 'no' ? track : Brand.red} />
    </Svg>
  );
}

/** The dial with its words, for a tile: "◔ your size". */
export function SizeGauge({ level, compact = false }: { level: YourSizeLevel; compact?: boolean }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.row} accessible accessibilityLabel={`${YOUR_SIZE_LABEL[level]}, from the shop’s size list`}>
      <SizeDial level={level} size={compact ? 18 : 22} track={c.lineStrong} />
      <Text style={[s.text, compact && s.textCompact, level === 'no' && s.textNo]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
        {YOUR_SIZE_LABEL[level]}
      </Text>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    text: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },
    textCompact: { fontSize: TextSize.small },
    textNo: { color: c.textDim },
  });
