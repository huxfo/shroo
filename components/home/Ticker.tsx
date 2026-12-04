import { StyleSheet, Text, View } from 'react-native';

import { Marquee } from '@/components/motion/Marquee';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE } from '@/constants/theme';

/**
 * The red strip under the logo bar, sliding sideways for ever: who Shroo is
 * and what it does, a few words at a time. The first thing on the home page
 * that moves — small, so it sets the pace without shouting.
 */
export function Ticker({ items }: { items: string[] }) {
  return (
    <View style={s.strip}>
      <Marquee speed={34}>
        {items.map((t) => (
          <View key={t} style={s.item}>
            <Text style={s.text} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {t}
            </Text>
            <View style={s.dot} />
          </View>
        ))}
      </Marquee>
    </View>
  );
}

const s = StyleSheet.create({
  strip: { backgroundColor: Brand.red, overflow: 'hidden', height: 36, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center' },
  text: { fontFamily: Fonts.sansBold, fontSize: 11, letterSpacing: 2.2, color: Brand.offWhite, textTransform: 'uppercase' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: Brand.offWhite, opacity: 0.7, marginHorizontal: 22 },
});
