import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { web } from '@/constants/motion';

/**
 * A darkening from clear (top) to `opacity` (bottom) laid over a photo, so
 * white words on it always read. One smooth CSS gradient on the website; a
 * stack of thin strips in the app, where there's no gradient without another
 * dependency. Fills its parent unless `style` places it.
 */
export function Shade({ opacity = 0.62, from = 0.3, rgb = '10,6,10', style }: { opacity?: number; /** Where the darkening starts, 0 (top) – 1. */ from?: number; rgb?: string; style?: StyleProp<ViewStyle> }) {
  if (Platform.OS === 'web') {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          web({ backgroundImage: `linear-gradient(to bottom, rgba(${rgb},0) ${Math.round(from * 100)}%, rgba(${rgb},${opacity}) 100%)` }),
          style,
        ]}
      />
    );
  }
  const strips = 24;
  const start = Math.round(strips * from);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {Array.from({ length: strips }, (_, i) => Math.max(0, (i - start) / (strips - 1 - start)) ** 1.4 * opacity).map((o, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: `rgba(${rgb},${o.toFixed(3)})` }} />
      ))}
    </View>
  );
}
