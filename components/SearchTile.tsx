import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SizeGauge } from '@/components/fit/SizeGauge';
import { WardrobeIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { ProductImage } from '@/components/ProductImage';
import type { Product } from '@/constants/catalog';
import { YOUR_SIZE_LABEL, type YourSizeLevel } from '@/constants/fit/yourSize';
import { Dur, Ease, Moves, play, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/** The photo's height for a tile this wide — shared with the loading ghosts. */
export const searchTilePhotoHeight = (width: number) => Math.round(width * 1.3);

const amount = (price?: string | null) => (price ? Number.parseFloat(price.replace(/[^0-9.]/g, '')) : Number.NaN);

/** "−35%" for a piece the shop has marked down, from its two confirmed prices; nothing if they don't add up. */
function markdown(item: Product): string | null {
  const now = amount(item.price);
  const was = amount(item.wasPrice);
  if (!(was > now) || !(now > 0)) return null;
  const off = Math.round((1 - now / was) * 100);
  return off >= 5 ? `−${off}%` : null;
}

/**
 * A search result, and a tile on the shop pages. Searching is about
 * efficiency, so every one is the same shape with the same facts in the same
 * place — photo, shop, name, price — to compare at a glance.
 *
 * Under the pointer the photo pushes in, a red rule draws itself beneath it
 * and the name turns red: the same "this opens" language as the home page's
 * cards. A marked-down piece wears its saving in the corner. The save button
 * sits beside the card, not inside it (a <button> can't hold a <button> on
 * the web).
 */
function SearchTileBase({
  item,
  width,
  saved,
  onPress,
  onToggleSave,
  fit,
}: {
  item: Product;
  width: number;
  saved: boolean;
  onPress: () => void;
  onToggleSave: () => void;
  /** The "your size" gauge, once the shop has answered with its sizes. */
  fit?: YourSizeLevel | null;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const soldOut = item.availability.known && !item.availability.inStock;
  const off = markdown(item);
  const narrow = width < 240;
  const label = `${item.brand}, ${item.title}, ${item.price ? (item.wasPrice ? `on sale, ${item.price}, was ${item.wasPrice}` : item.price) : 'price not checked yet'}${soldOut ? ', sold out' : ''}${fit ? `, ${YOUR_SIZE_LABEL[fit]}` : ''}`;

  return (
    <View style={{ width }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        {({ hovered, pressed }) => (
          <>
            <HoverZoom active={hovered} scale={1.05} style={[s.photo, { height: searchTilePhotoHeight(width) }, pressed && s.photoPressed, soldOut && s.photoSoldOut]}>
              <ProductImage listing={item} style={s.fill} iconSize={26} recyclingKey={item.id} />
            </HoverZoom>
            {(soldOut || off) && (
              <View style={[s.tag, !soldOut && s.tagSale]}>
                <Text style={[s.tagText, !soldOut && s.tagTextSale]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                  {soldOut ? 'sold out' : off}
                </Text>
              </View>
            )}
            <View style={[s.rule, transition('transform', Dur.slow), hovered && s.ruleOn]} />
            <Text style={s.brand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
              {item.brand}
            </Text>
            <Text style={[s.title, transition('color', Dur.base), hovered && s.titleHover]} numberOfLines={2} importantForAccessibility="no">
              {item.title}
            </Text>
            <View style={s.priceRow} importantForAccessibility="no-hide-descendants">
              {item.price ? (
                <>
                  <Text style={[s.price, !!item.wasPrice && s.priceSale]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {item.price}
                  </Text>
                  {item.wasPrice ? <Text style={s.was}>{item.wasPrice}</Text> : null}
                </>
              ) : (
                <Text style={s.checking}>checking price…</Text>
              )}
              {fit && !narrow && (
                <View style={s.gauge}>
                  <SizeGauge level={fit} />
                </View>
              )}
            </View>
            {/* On a phone's two-up grid there isn't room beside the price: the gauge gets its own line. */}
            {fit && narrow && (
              <View style={s.gaugeBelow}>
                <SizeGauge level={fit} compact />
              </View>
            )}
          </>
        )}
      </Pressable>
      <Pressable
        style={({ hovered, pressed }) => [s.save, transition('transform, background-color', Dur.base, Ease.spring), hovered && s.saveHover, pressed && s.savePressed]}
        hitSlop={6}
        onPress={onToggleSave}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        accessibilityLabel={saved ? 'in your wardrobes, tap to change' : 'save to wardrobe'}>
        {/* Keyed on `saved` so the pop replays each time it's saved. */}
        <View key={saved ? 'on' : 'off'} style={saved ? play(Moves.pop, Dur.slow, Ease.spring) : undefined}>
          <WardrobeIcon size={20} color={saved ? Brand.red : c.text} filled={saved} />
        </View>
      </Pressable>
    </View>
  );
}

export const SearchTile = memo(
  SearchTileBase,
  (a, b) =>
    a.item.id === b.item.id &&
    a.width === b.width &&
    a.saved === b.saved &&
    a.fit === b.fit &&
    a.item.price === b.item.price &&
    a.item.wasPrice === b.item.wasPrice &&
    a.item.verifiedAt === b.item.verifiedAt &&
    a.item.availability.known === b.item.availability.known,
);

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    photo: { width: '100%', backgroundColor: c.card, borderRadius: 4, ...transition('opacity', Dur.fast) },
    photoPressed: { opacity: 0.86 },
    photoSoldOut: { opacity: 0.6 },
    fill: { width: '100%', height: '100%' },
    tag: { position: 'absolute', left: 8, top: 8, backgroundColor: Brand.offWhite, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    tagSale: { backgroundColor: Brand.red },
    tagText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.5, color: c.textDim, textTransform: 'uppercase' },
    tagTextSale: { color: Brand.offWhite, letterSpacing: 0.4, fontSize: TextSize.small },
    // A red rule that draws itself under the photo on hover.
    rule: { height: 3, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], ...web({ transformOrigin: 'left center' }) },
    ruleOn: { transform: [{ scaleX: 1 }] },
    brand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, color: c.textDim, textTransform: 'uppercase', marginTop: 9 },
    title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 18, color: c.text, marginTop: 3, minHeight: 36 },
    titleHover: { color: Brand.red },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6, flexWrap: 'wrap' },
    gauge: { marginLeft: 'auto', alignSelf: 'center' },
    gaugeBelow: { marginTop: 5, alignSelf: 'flex-start' },
    price: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    priceSale: { color: Brand.red },
    was: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textFaint, textDecorationLine: 'line-through' },
    checking: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint },
    save: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(247,243,236,0.94)',
      boxShadow: '0 2px 10px rgba(30,27,24,0.12)',
    },
    saveHover: { transform: [{ scale: 1.1 }], backgroundColor: '#FFFFFF' },
    savePressed: { transform: [{ scale: 0.9 }] },
  });
