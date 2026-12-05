import { StyleSheet, Text, View } from 'react-native';

import { CountUp } from '@/components/motion/CountUp';
import { Reveal } from '@/components/motion/Reveal';
import { stagger } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Shroo in three numbers, counted up as they scroll into view. Every figure
 * is read off the catalogue that's actually loaded — how many shops it
 * covers, how many pieces are in it — never a rounded-up boast. Left out
 * entirely until the catalogue is in.
 */
export function StatsStrip({ wide, pad, shops, pieces }: { wide: boolean; pad: number; shops: number; pieces: number }) {
  const s = useThemedStyles(makeStyles);
  if (shops <= 0 || pieces <= 0) return null;
  const stats: { value: number; label: string }[] = [
    { value: shops, label: 'independent shops, one search' },
    { value: pieces, label: 'pieces in one place' },
    { value: 1, label: 'wardrobe to keep them in' },
  ];
  return (
    <View style={[s.strip, { paddingHorizontal: pad, flexDirection: wide ? 'row' : 'column' }]}>
      {stats.map((st, i) => (
        <Reveal key={st.label} delay={stagger(i, 110)} style={[s.stat, wide ? s.statWide : s.statNarrow, i > 0 && (wide ? s.ruleLeft : s.ruleTop)]}>
          <CountUp value={st.value} style={[s.value, { fontSize: wide ? 84 : 56, lineHeight: wide ? 78 : 52, paddingTop: wide ? 8 : 6 }]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} />
          <Text style={s.label}>{st.label}</Text>
        </Reveal>
      ))}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    strip: { borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: Brand.red, backgroundColor: c.bg },
    stat: { alignItems: 'center' },
    statWide: { flex: 1, paddingVertical: 40 },
    statNarrow: { paddingVertical: 24 },
    ruleLeft: { borderLeftWidth: 1, borderColor: c.lineStrong },
    ruleTop: { borderTopWidth: 1, borderColor: c.lineStrong },
    // The logo's face: its figures are all one width, so the count doesn't jiggle.
    value: { fontFamily: Fonts.logo, color: Brand.red, letterSpacing: -3 },
    label: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, color: c.text, textTransform: 'uppercase', marginTop: 4 },
  });
