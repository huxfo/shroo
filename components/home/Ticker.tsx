import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Marquee } from '@/components/motion/Marquee';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** With "reduce motion" on, how long each message stays before the next. */
const STILL_MS = 4500;

/**
 * The red strip under the logo bar: what Shroo stands for, a few words at a
 * time, sliding right to left for ever (`VALUES_TICKER` in
 * constants/positioning.ts). It holds still under the pointer so a message
 * can be read. With "reduce motion" on, or in the phone app, nothing slides:
 * one message at a time, swapped every few seconds.
 */
export function Ticker({ items, wide = true }: { items: string[]; wide?: boolean }) {
  const reduced = useReducedMotion();
  const still = reduced || Platform.OS !== 'web';

  return (
    // data-nosnippet: keep Google from quoting the strip under shroo in results.
    <View {...{ dataSet: { nosnippet: '' } }} style={[s.strip, !wide && s.stripNarrow]} accessibilityRole="text" aria-label={items.join('. ')}>
      {still ? (
        <StillMessage items={items} wide={wide} />
      ) : (
        <Marquee speed={wide ? 40 : 32} pauseOnHover>
          {items.map((t) => (
            <View key={t} style={s.item} aria-hidden>
              <Text style={[s.text, !wide && s.textNarrow]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {t}
              </Text>
              <View style={[s.dot, !wide && s.dotNarrow]} />
            </View>
          ))}
        </Marquee>
      )}
    </View>
  );
}

function StillMessage({ items, wide }: { items: string[]; wide: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % items.length), STILL_MS);
    return () => clearInterval(t);
  }, [items.length]);

  return (
    <Text style={[s.text, !wide && s.textNarrow, s.center]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} aria-hidden>
      {items[i % items.length]}
    </Text>
  );
}

const s = StyleSheet.create({
  strip: { backgroundColor: Brand.red, overflow: 'hidden', height: 36, justifyContent: 'center' },
  stripNarrow: { height: 32 },
  item: { flexDirection: 'row', alignItems: 'center' },
  text: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.9, color: Brand.offWhite, textTransform: 'uppercase' },
  textNarrow: { fontSize: TextSize.small, letterSpacing: 0.7 },
  center: { textAlign: 'center', paddingHorizontal: 16 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: Brand.offWhite, opacity: 0.7, marginHorizontal: 22 },
  dotNarrow: { marginHorizontal: 16 },
});
