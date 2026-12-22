import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GUTTER, LINE } from '@/components/grid/Grid';
import { ProductImage } from '@/components/ProductImage';
import type { Product } from '@/constants/catalog';
import { YOUR_SIZE_LABEL, type YourSizeLevel } from '@/constants/fit/yourSize';
import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { tidyName, tidyPrice } from '@/constants/tidy';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** A photo box in the grid, width over height. */
export const PHOTO_ASPECT = 217 / 280;
/** Name, shop and price, hung a line's breath under the photo. */
export const CAPTION_H = LINE * 3 + 10;
/** Between one row of pieces and the next. */
export const ROW_GAP = GUTTER * 2;

/**
 * One piece: its photo filling a box of the grid, then its name, its shop and
 * its price on three lines, always in the same place. No badges, no icons and
 * nothing over the photo. "£34, was £69" says it's reduced, and "save" adds it
 * to a wardrobe.
 *
 * It's as wide as whatever it's put in. `large` stretches the photo to fill
 * the height it's given instead, for a piece shown across two columns and two
 * rows. The save control sits beside the pressable card, not inside it (a
 * <button> can't hold a <button> on the web).
 */
function SearchTileBase({
  item,
  width,
  large = false,
  saved,
  onPress,
  onToggleSave,
  fit,
  pending = 'checking price…',
}: {
  item: Product;
  width?: number;
  large?: boolean;
  saved?: boolean;
  onPress: () => void;
  onToggleSave?: () => void;
  /** Whether your size is there, once the shop has answered with its sizes. */
  fit?: YourSizeLevel | null;
  /** What stands in for the price while there isn't one. */
  pending?: string;
}) {
  const s = useThemedStyles(makeStyles);
  const soldOut = item.availability.known && !item.availability.inStock;
  const price = item.price ? tidyPrice(item.wasPrice ? `${item.price}, was ${item.wasPrice}` : item.price) : pending;
  const label = `${item.brand}, ${item.title}, ${item.price ? (item.wasPrice ? `on sale, ${price}` : price) : 'price not checked yet'}${soldOut ? ', sold out' : ''}${fit ? `, ${YOUR_SIZE_LABEL[fit]}` : ''}`;
  const line = soldOut ? 'sold out' : price;

  return (
    <View style={[width ? { width } : null, large && s.grow]}>
      <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={large && s.grow}>
        {({ hovered }) => (
          <>
            <ProductImage listing={item} style={[s.photo, large ? s.photoLarge : s.photoSmall, soldOut && s.faded]} iconSize={26} recyclingKey={item.id} maxWidth={large ? 1100 : 640} />
            <Text style={[s.name, transition('color', Dur.fast), hovered && s.red]} numberOfLines={1} importantForAccessibility="no">
              {tidyName(item.title)}
            </Text>
            <Text style={s.line} numberOfLines={1} importantForAccessibility="no">
              {fit ? `${item.brand}, ${YOUR_SIZE_LABEL[fit]}` : item.brand}
            </Text>
            <Text style={[s.line, !!onToggleSave && s.beside]} numberOfLines={1} importantForAccessibility="no">
              {line}
            </Text>
          </>
        )}
      </Pressable>
      {!!onToggleSave && (
        <Pressable onPress={onToggleSave} hitSlop={{ top: 12, bottom: 14, left: 12, right: 0 }} style={s.save} accessibilityRole="button" accessibilityLabel={saved ? `${item.title}, saved to your wardrobe, tap to change` : `add ${item.title} to wardrobe`}>
          {({ hovered }) => (
            <Text style={[s.line, saved && s.saved, hovered && s.red]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
              {saved ? 'saved' : 'save'}
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

export const SearchTile = memo(
  SearchTileBase,
  (a, b) =>
    a.item.id === b.item.id &&
    a.width === b.width &&
    a.large === b.large &&
    a.saved === b.saved &&
    a.fit === b.fit &&
    a.pending === b.pending &&
    a.item.price === b.item.price &&
    a.item.wasPrice === b.item.wasPrice &&
    a.item.verifiedAt === b.item.verifiedAt &&
    a.item.availability.known === b.item.availability.known,
);

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    grow: { flex: 1 },
    photo: { width: '100%', backgroundColor: c.bgSunk, marginBottom: 10 },
    photoSmall: { aspectRatio: PHOTO_ASPECT },
    photoLarge: { flex: 1 },
    faded: { opacity: 0.5 },
    name: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: LINE, color: c.text },
    line: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: LINE, color: c.text },
    // Leaves the end of the line for "save".
    beside: { paddingRight: 48 },
    red: { color: Brand.red },
    save: { position: 'absolute', right: 0, bottom: 0, ...web({ cursor: 'pointer' }) },
    saved: { fontFamily: Fonts.sansBold, color: Brand.red },
  });
