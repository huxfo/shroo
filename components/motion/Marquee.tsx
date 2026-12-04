import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { web } from '@/constants/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * An endless ticker — the strip under the logo bar, the run of Manchester
 * labels, the footer's sign-off. `children` is one "set" of items; the strip
 * repeats it as many times as the window needs and slides the lot sideways
 * for ever, at the same speed whatever the width.
 *
 * Website only (a CSS animation). In the app, and with "reduce motion" on,
 * it's one still, clipped row. The repeats are hidden from screen readers —
 * they hear the set once.
 */
export function Marquee({
  children,
  speed = 46,
  reverse = false,
  style,
}: {
  children: ReactNode;
  /** px per second. */
  speed?: number;
  reverse?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [boxW, setBoxW] = useState(0);
  const [setW, setSetW] = useState(0);
  const moving = Platform.OS === 'web' && !reduced;

  const measure = (set: (w: number) => void) => (e: LayoutChangeEvent) => set(Math.round(e.nativeEvent.layout.width));

  // Each half of the track must cover the window on its own, or a gap shows
  // as the first half slides away.
  const perHalf = setW > 0 ? Math.max(1, Math.ceil(boxW / setW)) : 2;
  const halfW = setW * perHalf;
  const copies = moving ? perHalf * 2 : 1;

  return (
    <View style={[s.box, style]} onLayout={measure(setBoxW)}>
      <View
        style={[
          s.track,
          moving &&
            web({
              animationKeyframes: { from: { transform: 'translate3d(0,0,0)' }, to: { transform: 'translate3d(-50%,0,0)' } },
              animationDuration: `${Math.max(8, (halfW || 1200) / speed)}s`,
              animationTimingFunction: 'linear',
              animationIterationCount: 'infinite',
              animationDirection: reverse ? 'reverse' : 'normal',
              willChange: 'transform',
            }),
        ]}>
        {Array.from({ length: copies }, (_, i) => (
          <View
            key={i}
            style={s.set}
            onLayout={i === 0 ? measure(setSetW) : undefined}
            aria-hidden={i > 0}
            importantForAccessibility={i > 0 ? 'no-hide-descendants' : 'auto'}>
            {children}
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { overflow: 'hidden', flexDirection: 'row' },
  // `flexShrink: 0` all the way down: the track is wider than its box on purpose.
  track: { flexDirection: 'row', flexShrink: 0 },
  set: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
});
