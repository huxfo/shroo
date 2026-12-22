import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArrowIcon, RulerIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Your fit, on the profile. Fit is the one setting that changes what the
 * shop shows you, so it gets the biggest card:
 *
 *   - nothing set yet: the one solid red card on the page — "describe your
 *     fit", and what doing so gets you;
 *   - set: your sizes laid out as plain facts (clothes, jeans, shoes).
 *
 * Either way the whole card opens the fit page.
 */
export function FitCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const { hasFit, sizes } = useStylePreferences();

  if (!hasFit) {
    return (
      <Pressable
        style={({ hovered, pressed }) => [s.card, s.cardRed, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.redHover, pressed && s.pressed, style]}
        onPress={() => router.push('/style')}
        accessible
        accessibilityRole="button"
        accessibilityLabel="add your sizes"
        accessibilityHint="opens your sizes">
        {({ hovered }) => (
          <>
            <View style={s.labelRow}>
              <RulerIcon size={17} color={Brand.offWhite} weight={2} />
              <Text style={[s.label, s.labelOnRed]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                start here
              </Text>
            </View>
            <Text style={s.redTitle}>add your sizes</Text>
            <Text style={s.redSub}>
              tap the sizes you usually wear. every piece then shows whether yours is in stock.
            </Text>
            <View style={s.redGo}>
              <Text style={s.redGoText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                set my sizes
              </Text>
              <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
                <ArrowIcon size={16} color={Brand.red} weight={2.2} />
              </View>
            </View>
          </>
        )}
      </Pressable>
    );
  }

  const facts = [
    (sizes.letter || sizes.uk) && { label: 'clothes', value: [sizes.letter, sizes.uk && `uk ${sizes.uk}`].filter(Boolean).join(' · ') },
    sizes.jeansWaist && { label: 'jeans', value: sizes.jeansLeg ? `${sizes.jeansWaist}/${sizes.jeansLeg}` : `w${sizes.jeansWaist}` },
    sizes.shoe && { label: 'shoes', value: `uk ${sizes.shoe}` },
  ].filter(Boolean) as { label: string; value: string }[];

  const bits = facts.map((f) => `${f.label} ${f.value}`);

  return (
    <Pressable
      style={({ hovered, pressed }) => [s.card, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.hover, pressed && s.pressed, style]}
      onPress={() => router.push('/style')}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`your sizes: ${bits.join(', ')}`}
      accessibilityHint="change your sizes">
      {({ hovered }) => (
        <>
          <View style={s.labelRow}>
            <RulerIcon size={17} color={Brand.red} weight={2} />
            <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              your sizes
            </Text>
            <View style={s.edit}>
              <Text style={s.editText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                edit
              </Text>
              <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
                <ArrowIcon size={15} color={Brand.red} weight={2.2} />
              </View>
            </View>
          </View>

          {facts.length > 0 && (
            <View style={s.facts}>
              {facts.map((f) => (
                <View key={f.label} style={s.fact}>
                  <Text style={s.factValue} numberOfLines={1}>
                    {f.value.toLowerCase()}
                  </Text>
                  <Text style={s.factLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {f.label}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <Text style={s.note}>pieces sold out in your size are hidden.</Text>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { padding: 24, borderRadius: 22, backgroundColor: c.card, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', ...web({ cursor: 'pointer' }) },
    cardRed: { backgroundColor: Brand.red },
    hover: { transform: [{ translateY: -3 }], boxShadow: '0 18px 40px rgba(30,27,24,0.10)' },
    redHover: { transform: [{ translateY: -3 }], boxShadow: '0 18px 40px rgba(200,36,43,0.30)' },
    pressed: { transform: [{ scale: 0.99 }] },

    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: Brand.red, textTransform: 'uppercase' },
    labelOnRed: { color: Brand.offWhite },
    edit: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    editText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.red, textTransform: 'uppercase' },
    arrowGo: { transform: [{ translateX: 4 }] },

    redTitle: { fontFamily: Fonts.display, fontSize: TextSize.medium, lineHeight: 32, color: Brand.offWhite, marginTop: 14 },
    redSub: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: Brand.offWhite, opacity: 0.92, marginTop: 8, maxWidth: 520 },
    redGo: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, height: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: Brand.offWhite, marginTop: 20 },
    redGoText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.red, textTransform: 'uppercase' },

    facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, borderTopWidth: 1.5, borderColor: Brand.red },
    fact: { flexGrow: 1, minWidth: 96, paddingVertical: 14, paddingRight: 16, borderBottomWidth: 1, borderColor: c.line },
    factValue: { fontFamily: Fonts.display, fontSize: TextSize.medium, color: c.text },
    factLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, color: c.textDim, textTransform: 'uppercase', marginTop: 2 },

    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
    tag: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong },
    tagOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    tagText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    tagTextOn: { color: Brand.offWhite },
    note: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.textDim, marginTop: 16 },
  });
