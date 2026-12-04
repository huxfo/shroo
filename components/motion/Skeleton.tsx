import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { web } from '@/constants/motion';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A placeholder block that breathes while the real thing loads — the shape of
 * what's coming instead of a bare spinner. On the website it pulses gently;
 * in the app (and with "reduce motion" on, via the global rule in
 * `app/+html.tsx`) it's a still block.
 */
export function Skeleton({
  width = '100%',
  height,
  radius = 10,
  style,
}: {
  width?: DimensionValue;
  height: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useThemedStyles(makeStyles);
  return <View style={[s.block, { width, height, borderRadius: radius }, style]} />;
}

/**
 * A grid of product-tile ghosts, for the shop pages and search while the
 * catalogue is on its way. Same proportions as `SearchTile`, so nothing jumps
 * when the real tiles land.
 */
export function SkeletonGrid({ columns, tileWidth, gap, rows = 2 }: { columns: number; tileWidth: number; gap: number; rows?: number }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={[s.grid, { gap }]} accessibilityRole="progressbar" accessibilityLabel="loading">
      {Array.from({ length: columns * rows }, (_, i) => (
        <View key={i} style={{ width: tileWidth, gap: 8, marginBottom: 14 }}>
          <Skeleton height={Math.round(tileWidth * 1.3)} radius={4} />
          <Skeleton width="45%" height={12} radius={6} />
          <Skeleton width="80%" height={12} radius={6} />
          <Skeleton width="30%" height={14} radius={6} />
        </View>
      ))}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    block: {
      backgroundColor: c.bgSunk,
      ...web({
        animationKeyframes: { '0%': { opacity: 1 }, '50%': { opacity: 0.5 }, '100%': { opacity: 1 } },
        animationDuration: '1400ms',
        animationTimingFunction: 'ease-in-out',
        animationIterationCount: 'infinite',
      }),
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
  });
