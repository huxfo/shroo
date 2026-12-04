import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Ease, transition } from '@/constants/motion';

/**
 * A photo that eases a few percent closer while its card is hovered — the
 * slow "push in" on every story, panel and product tile. It only clips and
 * scales: the parent `Pressable` owns the hover and passes it down as
 * `active`, so the whole card (photo and words) reacts as one.
 *
 * Website only in effect — nothing hovers in the app — and switched off with
 * every other transition under "reduce motion" (`app/+html.tsx`).
 */
export function HoverZoom({
  active,
  scale = 1.05,
  ms = 900,
  style,
  children,
}: {
  active: boolean;
  scale?: number;
  ms?: number;
  /** The frame: give it the size (and any radius); the photo inside fills it. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={[s.frame, style]}>
      <View style={[s.inner, transition('transform', ms, Ease.out), active && { transform: [{ scale }] }]}>{children}</View>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { overflow: 'hidden' },
  inner: { width: '100%', height: '100%' },
});
