import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/BrandMark';
import { SizeGauge } from '@/components/fit/SizeGauge';
import { WardrobeIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import type { FeedItem } from '@/constants/catalog';
import { YOUR_SIZE_LABEL, type YourSizeLevel } from '@/constants/fit/yourSize';
import { Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

export type TileItem = FeedItem;

const ON_PHOTO = '#FBF3E7';
/** The save icon sits on a white disc in every theme, so it's always ink-black. */
const SAVE_INK = '#1E1B18';

/**
 * The reference image height icons/marks scale against — a 2-up phone
 * column (170px) at the old uniform 1.3× ratio. Image height varies with
 * both the column width (responsive grid) and the photo's own shape, and
 * this scales off the result of *both*, not just one: a narrow column and a
 * short, wide photo should look equally "small".
 */
const BASE_IMAGE_HEIGHT = 170 * 1.3;

export const CAPTION_H = 46;

/**
 * Each photo's own shape (height ÷ width), learned when it first loads and
 * kept for the rest of the visit, so a tile is exactly as tall as its photo
 * and the whole picture shows — never cropped to a made-up ratio. Until a
 * photo has loaded its tile uses DEFAULT_RATIO (a typical 4:5 product shot)
 * and shows the photo uncropped inside it. Clamped so an extreme banner or
 * strip can't wreck the grid; anything past the clamp is still shown whole,
 * just with a little background either side.
 */
const imageRatios = new Map<string, number>();
const DEFAULT_RATIO = 1.25;
const MIN_RATIO = 0.6;
const MAX_RATIO = 2;

function ratioFor(item: TileItem): number {
  return imageRatios.get(item.image) ?? DEFAULT_RATIO;
}

export function tileImageHeight(item: TileItem, width: number): number {
  return Math.round(width * ratioFor(item));
}
export function tileHeight(item: TileItem, width: number): number {
  return tileImageHeight(item, width) + CAPTION_H;
}

/** Icons and marks scale gently with the card's actual image height — small tile, small mark. */
function scaleFor(imageHeight: number): number {
  return Math.min(1.4, Math.max(0.82, imageHeight / BASE_IMAGE_HEIGHT));
}

type Props = {
  item: TileItem;
  width: number;
  /** Fixed image height (for the staggered grid). Defaults to a uniform 1.3× width. */
  imageHeight?: number;
  onPress: () => void;
  saved?: boolean;
  onToggleSave?: () => void;
  removable?: boolean;
  /** The "your size" gauge, once the shop has answered with its sizes. */
  fit?: YourSizeLevel | null;
};

function ProductTileBase({ item, width, imageHeight, onPress, saved, onToggleSave, removable, fit }: Props) {
  const s = useThemedStyles(makeStyles);
  // Re-render once this tile's photo reports its real shape. Read from the
  // shared map rather than kept in state, so a recycled tile showing a new
  // product never carries over the previous product's shape.
  const [, setMeasured] = useState(0);
  const measured = imageRatios.get(item.image);
  const imgH = measured !== undefined ? Math.round(width * measured) : (imageHeight ?? tileImageHeight(item, width));
  const onAspectRatio = (r: number) => {
    const clamped = Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));
    if (imageRatios.get(item.image) === clamped) return;
    imageRatios.set(item.image, clamped);
    setMeasured((n) => n + 1);
  };
  // `onHoverIn`/`onHoverOut` only ever fire with a mouse — on native this
  // state simply never changes, so the hover style never applies.
  const [hovered, setHovered] = useState(false);
  // A bigger card reads better with a bigger brand mark and save button; a
  // small one needs them out of the way. Scales off the card's actual image
  // height — the dimension that varies, both from the photo's own shape
  // and from the responsive column width — not the width prop, which alone
  // is identical for every tile in the same row.
  const scale = scaleFor(imgH);
  const saveSize = Math.round(26 * scale);

  const saveLabel = removable
    ? 'remove from this wardrobe'
    : saved
      ? 'in your wardrobes, tap to change'
      : 'save to wardrobe';
  // A tile only quotes a price the shop has confirmed. Until then it says so,
  // rather than showing a number from a stale capture as though it were current.
  const priceLabel = item.price
    ? item.wasPrice
      ? `on sale, was ${item.wasPrice}, now ${item.price}`
      : item.price
    : 'price not checked yet';
  const soldOut = item.availability.known && !item.availability.inStock;
  const cardLabel =
    `${item.brand}, ${item.title}, ${priceLabel}` +
    (soldOut ? ', sold out' : '') +
    (fit ? `, ${YOUR_SIZE_LABEL[fit]}` : '') +
    (saved || removable ? ', saved' : '');

  // The save button is a sibling laid over the card, not a child of it — on
  // the web the card is a <button>, and a button can't contain another.
  return (
    <View style={{ width }}>
      <Pressable
        style={[s.card, { width }, hovered && s.cardHovered]}
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={cardLabel}
        accessibilityHint="opens the product"
        accessibilityActions={onToggleSave ? [{ name: 'save', label: saveLabel }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'save') onToggleSave?.();
        }}>
        <View style={[s.imgWrap, { height: imgH }]}>
          <ProductImage
            listing={item}
            style={[StyleSheet.absoluteFill, hovered && s.imgHovered]}
            iconSize={26}
            radius={14}
            recyclingKey={item.id}
            contentFit="contain"
            onAspectRatio={onAspectRatio}
          />

          <View style={s.priceChip} importantForAccessibility="no-hide-descendants">
            {item.price ? (
              <>
                {item.wasPrice && <Text style={s.priceWas} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>{item.wasPrice}</Text>}
                <Text style={[s.priceNow, item.wasPrice && s.priceNowSale]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {item.price}
                </Text>
              </>
            ) : (
              <Text style={s.priceUnknown} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>checking…</Text>
            )}
          </View>

          {fit && (
            <View style={s.gauge} importantForAccessibility="no-hide-descendants">
              <SizeGauge level={fit} compact />
            </View>
          )}

          {soldOut && (
            <View style={s.soldOut} importantForAccessibility="no-hide-descendants">
              <Text style={s.soldOutText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>sold out</Text>
            </View>
          )}
        </View>

        <View style={s.captionTop} importantForAccessibility="no-hide-descendants">
          <BrandMark brand={item.brand} size={Math.round(26 * scale)} />
          <Text style={s.brand} numberOfLines={1}>
            {item.brand}
          </Text>
        </View>
        <Text style={s.name} numberOfLines={2} importantForAccessibility="no-hide-descendants">
          {item.title.toLowerCase()}
        </Text>
      </Pressable>
      {(onToggleSave || removable) && (
        <Pressable
          style={[s.save, { width: saveSize, height: saveSize, borderRadius: saveSize / 2 }]}
          hitSlop={14}
          onPress={onToggleSave}
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          accessibilityState={{ selected: !!saved || !!removable }}>
          {/* The wardrobe icon — outlined until saved, then coloured in black. */}
          <WardrobeIcon size={Math.round(17 * scale)} color={SAVE_INK} filled={saved || removable} />
        </Pressable>
      )}
    </View>
  );
}

export const ProductTile = memo(
  ProductTileBase,
  (a, b) =>
    a.item.id === b.item.id &&
    a.width === b.width &&
    a.imageHeight === b.imageHeight &&
    a.saved === b.saved &&
    a.removable === b.removable &&
    a.fit === b.fit &&
    // Re-render when a retailer check lands: the price chip and sold-out badge
    // both depend on it.
    a.item.price === b.item.price &&
    a.item.verifiedAt === b.item.verifiedAt &&
    a.item.availability.known === b.item.availability.known,
);

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 6 },
    cardHovered: { opacity: 0.96 },
    imgWrap: { borderRadius: 14, overflow: 'hidden', backgroundColor: c.bgSunk },
    imgHovered: { transform: [{ scale: 1.04 }] },

    save: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.92)',
    },

    priceChip: {
      position: 'absolute',
      left: 8,
      bottom: 8,
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.95)',
    },
    priceNow: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    priceNowSale: { color: c.primary },
    priceWas: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint, textDecorationLine: 'line-through' },
    priceUnknown: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint },

    gauge: {
      position: 'absolute',
      left: 8,
      top: 8,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.95)',
    },

    soldOut: {
      position: 'absolute',
      right: 8,
      bottom: 8,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 999,
      backgroundColor: 'rgba(10,6,6,0.74)',
    },
    soldOutText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.3, color: ON_PHOTO },

    captionTop: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
    brand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.1, color: c.text, flexShrink: 1 },
    name: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 18, minHeight: 36, color: c.textDim, paddingHorizontal: 2 },
  });
