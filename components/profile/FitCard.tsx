import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArrowIcon, CheckIcon, RulerIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Your fit, on the profile. Fit is the one setting that changes what the
 * shop shows you, so it gets the biggest card:
 *
 *   - nothing set yet: the one solid red card on the page — "describe your
 *     fit", and what doing so gets you;
 *   - set: your sizes laid out as plain facts (height, build, tops, bottoms),
 *     how you dress, and whether measurements are saved.
 *
 * Either way the whole card opens the fit page.
 */
export function FitCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const { hasFit, hasMeasurements, height, build, sizeTop, sizeBottom, selected } = useStylePreferences();

  if (!hasFit) {
    return (
      <Pressable
        style={({ hovered, pressed }) => [s.card, s.cardRed, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.redHover, pressed && s.pressed, style]}
        onPress={() => router.push('/style')}
        accessible
        accessibilityRole="button"
        accessibilityLabel="describe your fit"
        accessibilityHint="opens your fit profile — style, body and measurements">
        {({ hovered }) => (
          <>
            <View style={s.labelRow}>
              <RulerIcon size={17} color={Brand.offWhite} weight={2} />
              <Text style={[s.label, s.labelOnRed]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                start here
              </Text>
            </View>
            <Text style={s.redTitle}>describe your fit</Text>
            <Text style={s.redSub}>
              your usual sizes or your measurements. once a shop confirms your size isn’t in stock, that item drops out of your feed — give it either
              one and it starts working straight away.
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
    height && { label: 'height', value: height },
    build && { label: 'build', value: build },
    sizeTop && { label: 'tops', value: sizeTop },
    sizeBottom && { label: 'bottoms', value: sizeBottom },
  ].filter(Boolean) as { label: string; value: string }[];

  const bits = [
    height,
    build,
    sizeTop && `top ${sizeTop}`,
    sizeBottom && `btm ${sizeBottom}`,
    selected.length ? selected.slice(0, 2).join(', ').toLowerCase() : null,
    hasMeasurements ? 'measurements ✓' : null,
  ].filter(Boolean);

  return (
    <Pressable
      style={({ hovered, pressed }) => [s.card, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.hover, pressed && s.pressed, style]}
      onPress={() => router.push('/style')}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`your fit: ${bits.join(', ')}`}
      accessibilityHint="edit your fit profile">
      {({ hovered }) => (
        <>
          <View style={s.labelRow}>
            <RulerIcon size={17} color={Brand.red} weight={2} />
            <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              your fit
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

          {(selected.length > 0 || hasMeasurements) && (
            <View style={s.tags}>
              {hasMeasurements && (
                <View style={[s.tag, s.tagOn]}>
                  <CheckIcon size={13} color={Brand.offWhite} weight={2.6} />
                  <Text style={[s.tagText, s.tagTextOn]}>measurements saved</Text>
                </View>
              )}
              {selected.slice(0, 4).map((t) => (
                <View key={t} style={s.tag}>
                  <Text style={s.tagText}>{t.toLowerCase()}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={s.note}>the shop hides pieces once a shop confirms your size is gone.</Text>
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
    label: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2.4, color: Brand.red, textTransform: 'uppercase' },
    labelOnRed: { color: Brand.offWhite },
    edit: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    editText: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 1.6, color: Brand.red, textTransform: 'uppercase' },
    arrowGo: { transform: [{ translateX: 4 }] },

    redTitle: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 32, color: Brand.offWhite, marginTop: 14 },
    redSub: { fontFamily: Fonts.sansMedium, fontSize: 14, lineHeight: 20, color: Brand.offWhite, opacity: 0.92, marginTop: 8, maxWidth: 520 },
    redGo: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, height: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: Brand.offWhite, marginTop: 20 },
    redGoText: { fontFamily: Fonts.sansBold, fontSize: 12.5, letterSpacing: 1.6, color: Brand.red, textTransform: 'uppercase' },

    facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, borderTopWidth: 1.5, borderColor: Brand.red },
    fact: { flexGrow: 1, minWidth: 96, paddingVertical: 14, paddingRight: 16, borderBottomWidth: 1, borderColor: c.line },
    factValue: { fontFamily: Fonts.display, fontSize: 24, color: c.text },
    factLabel: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.8, color: c.textDim, textTransform: 'uppercase', marginTop: 2 },

    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
    tag: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong },
    tagOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    tagText: { fontFamily: Fonts.sansSemi, fontSize: 12.5, color: c.text },
    tagTextOn: { color: Brand.offWhite },
    note: { fontFamily: Fonts.sansMedium, fontSize: 12.5, lineHeight: 18, color: c.textDim, marginTop: 16 },
  });
