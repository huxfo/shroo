import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { ArrowIcon, BackIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { Reveal } from '@/components/motion/Reveal';
import { ProductImage } from '@/components/ProductImage';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

export type RailCategory = {
  key: string;
  label: string;
  /** How many pieces the catalogue has of this kind right now. */
  count: number;
  /** A piece of this kind, for the card's photo. */
  product: Product;
};

/**
 * "Shop by category" — the catalogue's biggest sections as a row of cards
 * you can flick through sideways, each opening the shop already narrowed to
 * that kind. Every card's photo is a real piece from that section and its
 * count is the real count, so the rail is a true index of what's in.
 *
 * It scrolls by touch, trackpad or the two arrow buttons (wide screens);
 * cards snap into place.
 */
export function CategoryRail({
  wide,
  pad,
  categories,
  onCategory,
  onAll,
}: {
  wide: boolean;
  pad: number;
  categories: RailCategory[];
  onCategory: (key: string) => void;
  onAll: () => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const rail = useRef<ScrollView>(null);
  const x = useRef(0);
  if (categories.length === 0) return null;

  const cardW = wide ? 232 : 148;
  const gap = wide ? 18 : 10;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    x.current = e.nativeEvent.contentOffset.x;
  };
  const nudge = (dir: 1 | -1) => rail.current?.scrollTo({ x: Math.max(0, x.current + dir * (cardW + gap) * 3), animated: true });

  return (
    <View style={[s.block, { paddingTop: wide ? 64 : 36 }]}>
      <Reveal style={[s.head, { paddingHorizontal: pad }]}>
        <View style={s.headText}>
          <Kicker>straight to it</Kicker>
          <Display size={TextSize.medium} color={c.text} style={s.title}>
            shop by category
          </Display>
        </View>
        <View style={s.headActions}>
          <Button label="everything" onPress={onAll} variant="outline" size="sm" arrow role="link" accessibilityLabel="shop everything" />
          {wide && (
            <View style={s.arrows}>
              {([-1, 1] as const).map((dir) => (
                <Pressable
                  key={dir}
                  onPress={() => nudge(dir)}
                  accessibilityRole="button"
                  accessibilityLabel={dir < 0 ? 'scroll categories back' : 'scroll categories on'}
                  style={({ hovered, pressed }) => [s.arrow, transition('background-color, transform', Dur.base, Ease.out), hovered && s.arrowHover, pressed && s.arrowPressed]}>
                  {({ hovered }) => (dir < 0 ? <BackIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} /> : <ArrowIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} />)}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </Reveal>

      <Reveal delay={90}>
        <ScrollView
          ref={rail}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          snapToInterval={cardW + gap}
          decelerationRate="fast"
          style={web({ scrollbarWidth: 'none', scrollSnapType: 'x proximity', scrollPaddingLeft: pad, scrollPaddingRight: pad })}
          contentContainerStyle={{ paddingHorizontal: pad, gap, paddingBottom: 6 }}>
          {categories.map((cat) => (
            <Pressable
              key={cat.key}
              onPress={() => onCategory(cat.key)}
              accessibilityRole="link"
              accessibilityLabel={`shop ${cat.label}, ${cat.count} pieces`}
              style={[{ width: cardW }, web({ scrollSnapAlign: 'start' })]}>
              {({ hovered }) => (
                <>
                  <HoverZoom active={hovered} scale={1.07} style={[s.photo, { height: Math.round(cardW * 1.3) }]}>
                    <ProductImage listing={cat.product} style={s.fill} iconSize={26} />
                  </HoverZoom>
                  <View style={[s.rule, transition('transform', Dur.slow), hovered && s.ruleOn]} />
                  <Text style={[s.label, { fontSize: TextSize.small }, transition('color', Dur.base), hovered && s.labelHover]} numberOfLines={1}>
                    {cat.label}
                  </Text>
                  <Text style={s.count} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {cat.count.toLocaleString('en-GB')} pieces
                  </Text>
                </>
              )}
            </Pressable>
          ))}
        </ScrollView>
      </Reveal>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    block: { backgroundColor: c.bg, paddingBottom: 8 },
    head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 22 },
    headText: { flexShrink: 1 },
    title: { marginTop: 6 },
    headActions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 4 },
    arrows: { flexDirection: 'row', gap: 8 },
    arrow: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    arrowHover: { backgroundColor: Brand.red },
    arrowPressed: { transform: [{ scale: 0.92 }] },

    photo: { width: '100%', backgroundColor: c.card, borderRadius: 4 },
    fill: { width: '100%', height: '100%' },
    // A red rule that draws itself under the photo on hover.
    rule: { height: 3, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], ...web({ transformOrigin: 'left center' }) },
    ruleOn: { transform: [{ scaleX: 1 }] },
    label: { fontFamily: Fonts.display, color: c.text, marginTop: 9 },
    labelHover: { color: Brand.red },
    count: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, marginTop: 2 },
  });
