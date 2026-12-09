import { useEffect, useRef } from 'react';
import { Platform, Text, type StyleProp, type TextStyle } from 'react-native';

import { useReducedMotion } from '@/hooks/useReducedMotion';

const group = (n: number) => Math.round(n).toLocaleString('en-GB');

/**
 * A number that counts up to its value the first time it scrolls into view —
 * the home page's "29 shops, 12,000 pieces" strip.
 *
 * React always renders the real, final number (so the pre-rendered HTML, a
 * screen reader and the app all get the truth straight away); on the website
 * the digits on screen are then driven directly on the text node for a
 * second and handed back, ending on exactly what React rendered. With
 * "reduce motion" on it never moves.
 */
export function CountUp({
  value,
  ms = 1300,
  format = group,
  style,
  maxFontSizeMultiplier,
}: {
  value: number;
  ms?: number;
  format?: (n: number) => string;
  style?: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
}) {
  const ref = useRef<Text>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (Platform.OS !== 'web' || reduced || value <= 0) return;
    const node = ref.current as unknown as HTMLElement | null;
    // The text node React owns — written to in place, never replaced, so
    // React's own later updates still land on it.
    const text = node?.firstChild;
    if (!node || !text || text.nodeType !== 3 || typeof IntersectionObserver === 'undefined') return;

    let frame = 0;
    const final = format(value);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const started = performance.now();
        const tick = (now: number) => {
          // The first frame's timestamp can be a little before `started`; never let that run the count below 0.
          const t = Math.max(0, Math.min(1, (now - started) / ms));
          // Ease-out: fast through the small numbers, slowing into the real one.
          text.nodeValue = t < 1 ? format(value * (1 - (1 - t) ** 3)) : final;
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      text.nodeValue = final;
    };
  }, [value, ms, format, reduced]);

  return (
    <Text ref={ref} style={style} maxFontSizeMultiplier={maxFontSizeMultiplier}>
      {format(value)}
    </Text>
  );
}
