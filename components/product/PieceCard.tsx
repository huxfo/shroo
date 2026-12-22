import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { ProductImage } from '@/components/ProductImage';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, Moves, play, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * One piece as a card — the unit every rail of listings is made of (the home
 * page's "new in", a product's "you may also like", a wardrobe's shelf).
 * Photo, shop, name, price, and the words "view piece" with an arrow, so
 * there's no guessing what a tap does: it opens the product page.
 *
 * Under the pointer the photo pushes in, a red rule draws itself beneath it
 * and the arrow slides forward. The price is shown only once the shop has
 * confirmed it. The save button is a sibling laid over the photo, not a
 * child of the card — a button can't sit inside another on the web.
 */
export const PieceCard = memo(
  function PieceCard({
    item,
    width,
    saved,
    onPress,
    onToggleSave,
    cue = 'view piece',
    pending = 'checking price…',
  }: {
    item: Product;
    width: number;
    saved?: boolean;
    onPress: () => void;
    onToggleSave?: () => void;
    /** The words beside the arrow. */
    cue?: string;
    /** What stands in for the price while there isn't one. */
    pending?: string;
  }) {
    const { c } = useTheme();
    const s = useThemedStyles(makeStyles);
    const soldOut = item.availability.known && !item.availability.inStock;
    const photoH = Math.round(width * 1.28);
    // A narrow card (phones) has no room for the price and the cue side by side.
    const compact = width < 200;
    return (
      <View style={{ width }}>
        <Pressable
          onPress={onPress}
          accessibilityRole="link"
          accessibilityLabel={`${item.brand}, ${item.title}, ${item.price ?? 'price not checked yet'}${soldOut ? ', sold out' : ''}. ${cue}`}>
          {({ hovered, pressed }) => (
            <>
              <HoverZoom active={hovered} scale={1.06} style={[s.photo, { height: photoH }, pressed && s.photoPressed]}>
                <ProductImage listing={item} style={s.fill} iconSize={26} recyclingKey={item.id} />
              </HoverZoom>
              {soldOut && (
                <View style={s.soldOut}>
                  <Text style={s.soldOutText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    sold out
                  </Text>
                </View>
              )}
              <View style={[s.rule, transition('transform', Dur.slow), hovered && s.ruleOn]} />
              <Text style={s.brand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {item.brand}
              </Text>
              <Text style={[s.title, transition('color', Dur.base), hovered && s.titleHover]} numberOfLines={1}>
                {item.title}
              </Text>
              <View style={[s.foot, compact && s.footCompact]}>
                {item.price ? (
                  <View style={s.priceRow}>
                    <Text style={[s.price, !!item.wasPrice && s.priceSale]}>{item.price}</Text>
                    {item.wasPrice ? <Text style={s.was}>{item.wasPrice}</Text> : null}
                  </View>
                ) : (
                  <Text style={s.checking}>{pending}</Text>
                )}
                <View style={s.cue}>
                  <Text style={s.cueText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                    {cue}
                  </Text>
                  <View style={[transition('transform', Dur.base, Ease.out), hovered && s.cueGo]}>
                    <ArrowIcon size={15} color={Brand.red} weight={2.2} />
                  </View>
                </View>
              </View>
            </>
          )}
        </Pressable>
        {!!onToggleSave && (
          <Pressable
            onPress={onToggleSave}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={saved ? `${item.title}, in your wardrobe, tap to remove` : `add ${item.title} to wardrobe`}
            style={({ hovered, pressed }) => [s.save, transition('transform, background-color', Dur.base, Ease.spring), hovered && s.saveHover, pressed && s.savePressed]}>
            {/* Keyed on `saved` so the pop replays each time it's saved. */}
            <View key={saved ? 'on' : 'off'} style={saved ? play(Moves.pop, Dur.slow, Ease.spring) : undefined}>
              <WardrobeIcon size={20} color={saved ? Brand.red : c.text} filled={saved} />
            </View>
          </Pressable>
        )}
      </View>
    );
  },
  (a, b) =>
    a.item.id === b.item.id &&
    a.width === b.width &&
    a.saved === b.saved &&
    a.cue === b.cue &&
    a.pending === b.pending &&
    a.item.price === b.item.price &&
    a.item.wasPrice === b.item.wasPrice &&
    a.item.verifiedAt === b.item.verifiedAt &&
    a.item.availability.known === b.item.availability.known,
);

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    photo: { width: '100%', backgroundColor: c.card, borderRadius: 4, ...transition('opacity', Dur.fast) },
    photoPressed: { opacity: 0.86 },
    fill: { width: '100%', height: '100%' },
    soldOut: { position: 'absolute', left: 10, top: 10, backgroundColor: Brand.offWhite, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    soldOutText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.5, color: c.textDim, textTransform: 'uppercase' },
    // A red rule that draws itself under the photo on hover.
    rule: { height: 3, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], ...web({ transformOrigin: 'left center' }) },
    ruleOn: { transform: [{ scaleX: 1 }] },
    brand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, color: c.textDim, textTransform: 'uppercase', marginTop: 9 },
    title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text, marginTop: 3 },
    titleHover: { color: Brand.red },
    foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
    footCompact: { flexDirection: 'column', alignItems: 'flex-start', gap: 5 },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
    price: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    priceSale: { color: Brand.red },
    was: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textFaint, textDecorationLine: 'line-through' },
    checking: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint, flexShrink: 1 },
    cue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    cueText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.red, textTransform: 'uppercase' },
    cueGo: { transform: [{ translateX: 4 }] },

    save: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: 'rgba(247,243,236,0.94)',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 2px 10px rgba(30,27,24,0.12)',
    },
    saveHover: { transform: [{ scale: 1.1 }], backgroundColor: '#FFFFFF' },
    savePressed: { transform: [{ scale: 0.9 }] },
  });
