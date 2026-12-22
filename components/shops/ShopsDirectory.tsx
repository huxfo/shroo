import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { SiteFooter } from '@/components/SiteFooter';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { headingLevel } from '@/constants/a11y';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { profileFor } from '@/constants/shopProfiles';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/**
 * Every shop on Shroo, Manchester first. The shops are the point of Shroo, so
 * they get a page of their own rather than a line in the footer.
 */
export function ShopsDirectory() {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const router = useRouter();
  const shops = SHOPIFY_STORES.map((st) => ({ id: st.retailerId, name: st.brand, ...profileFor(st.retailerId) }));
  const groups = [
    { title: 'from manchester', items: shops.filter((x) => x.city === 'Manchester') },
    { title: 'from around the UK', items: shops.filter((x) => x.city !== 'Manchester') },
  ].filter((g) => g.items.length);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={[s.page, { paddingHorizontal: wide ? 48 : 20, paddingTop: wide ? 56 : 28 }]}>
        <Kicker>the shops</Kicker>
        <Display size={TextSize.large} color={Brand.red} style={s.title}>
          who’s on shroo
        </Display>
        <Text style={[s.intro, wide && s.introWide]}>
          {`${shops.length} independent UK shops, Manchester first. tap one to see its pieces, then buy straight from the shop.`}
        </Text>

        {groups.map((g) => (
          <View key={g.title} style={s.group}>
            <Text style={s.groupTitle} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {g.title}
            </Text>
            <View style={[s.grid, wide && s.gridWide]}>
              {g.items.map((shop) => (
                <Reveal key={shop.id} style={[s.cell, wide && s.cellWide]}>
                  <Pressable
                    onPress={() => router.push({ pathname: '/shops/[id]', params: { id: shop.id } })}
                    accessibilityRole="link"
                    accessibilityLabel={`${shop.name}${shop.city ? `, ${shop.city}` : ''}`}
                    style={s.card}>
                    <Text style={s.city} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      {shop.city ?? 'UK'}
                    </Text>
                    <Text style={s.name}>{shop.name}</Text>
                    <Text style={s.blurb}>{shop.blurb}</Text>
                    <View style={s.more}>
                      <Text style={s.moreText}>see the shop</Text>
                      <ArrowIcon size={14} color={Brand.red} />
                    </View>
                  </Pressable>
                </Reveal>
              ))}
            </View>
          </View>
        ))}

        <Text style={s.note}>
          run an independent UK clothing shop and want to be on shroo? email contact@shroo.uk. there’s no charge to be listed.
        </Text>
      </View>
      <SiteFooter />
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 1240, alignSelf: 'center', paddingBottom: 72 },
    title: { marginTop: 6 },
    intro: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.text, marginTop: 14, maxWidth: 640 },
    introWide: { fontSize: TextSize.small, lineHeight: 21 },
    group: { marginTop: 44 },
    groupTitle: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.textDim, marginBottom: 14 },
    grid: { gap: 14 },
    gridWide: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: '100%' },
    cellWide: { width: '32%', minWidth: 260, flexGrow: 1 },
    card: { backgroundColor: c.card, borderRadius: 18, padding: 20, minHeight: 170, borderWidth: 1, borderColor: c.line },
    city: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.5, textTransform: 'uppercase', color: Brand.red },
    name: { fontFamily: Fonts.sansBold, fontSize: TextSize.medium, color: c.text, marginTop: 6 },
    blurb: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 8, flexGrow: 1 },
    more: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
    moreText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },
    note: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 44, maxWidth: 640 },
  });
