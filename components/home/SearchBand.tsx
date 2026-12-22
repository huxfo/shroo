import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SearchIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { Display } from '@/components/ui/Display';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { TRENDING_SEARCHES } from '@/constants/shopping';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Search, right under the two shops — what Shroo is for, said once and big:
 * one field over every shop at the same time, and the trending searches as
 * one-tap chips for anyone who'd rather be shown something. The same search
 * as the magnifying glass in the bar; this is just the front door to it.
 */
export function SearchBand({ wide, pad, shops, onSearch }: { wide: boolean; pad: number; shops: number; onSearch: (query: string) => void }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const go = () => {
    const q = draft.trim();
    if (q) onSearch(q);
  };

  return (
    <View style={[s.band, { paddingHorizontal: pad, paddingVertical: wide ? 72 : 48 }]}>
      <Reveal style={s.inner}>
        <Text style={s.kicker} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {shops > 0 ? `${shops} INDEPENDENT SHOPS · ONE SEARCH` : 'INDEPENDENT SHOPS · ONE SEARCH'}
        </Text>
        <Display size={wide ? TextSize.large : TextSize.medium} color={c.text} align="center" style={s.title} header={1}>
          {wide ? 'what are you looking for?' : 'what are you\nlooking for?'}
        </Display>

        <View style={[s.field, transition('border-color, box-shadow', Dur.base), focused && s.fieldFocused]}>
          <SearchIcon size={22} color={focused ? Brand.red : c.textDim} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={go}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={wide ? 'a linen shirt, black ankle boots, something for saturday…' : 'a linen shirt, black boots…'}
            placeholderTextColor={c.textFaint}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={[s.input, web({ outlineStyle: 'none' })]}
            accessibilityLabel="search every shop"
          />
          <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="search" style={({ hovered, pressed }) => [s.go, transition('transform, opacity', Dur.fast), hovered && s.goHover, pressed && s.goPressed]}>
            <Text style={s.goText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              search
            </Text>
          </Pressable>
        </View>

        <View style={s.chips}>
          <Text style={s.chipsLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            trending
          </Text>
          {TRENDING_SEARCHES.slice(0, wide ? undefined : 2).map((t) => (
            <Pressable
              key={t}
              onPress={() => onSearch(t)}
              accessibilityRole="button"
              accessibilityLabel={`search ${t}`}
              style={({ hovered, pressed }) => [s.chip, transition('transform, border-color, background-color', Dur.base, Ease.spring), hovered && s.chipHover, pressed && s.chipPressed]}>
              {({ hovered }) => (
                <Text style={[s.chipText, transition('color', Dur.base), hovered && s.chipTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {t}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      </Reveal>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    band: { backgroundColor: c.bg, alignItems: 'center' },
    inner: { width: '100%', maxWidth: 880, alignItems: 'center' },
    kicker: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1.2, color: Brand.red },
    title: { marginTop: 10 },

    field: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      height: 64,
      marginTop: 28,
      paddingLeft: 22,
      paddingRight: 8,
      borderRadius: 999,
      borderWidth: 2,
      borderColor: c.lineStrong,
      backgroundColor: c.card,
    },
    fieldFocused: { borderColor: Brand.red, boxShadow: '0 10px 30px rgba(187,38,43,0.16)' },
    input: { flex: 1, minWidth: 0, height: '100%', fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    go: { height: 48, paddingHorizontal: 26, borderRadius: 999, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    goHover: { transform: [{ scale: 1.04 }] },
    goPressed: { transform: [{ scale: 0.96 }], opacity: 0.9 },
    goText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.offWhite },

    chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 20 },
    chipsLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, color: c.textFaint, textTransform: 'uppercase', marginRight: 4 },
    chip: { height: 36, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: c.card, justifyContent: 'center' },
    chipHover: { borderColor: Brand.red, transform: [{ translateY: -2 }] },
    chipPressed: { transform: [{ scale: 0.96 }] },
    chipText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    chipTextHover: { color: Brand.red },
  });
