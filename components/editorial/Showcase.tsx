import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HoverZoom } from '@/components/motion/HoverZoom';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { shopifySized } from '@/constants/imageProxy';

export type ShowcasePiece = {
  id: string;
  brand: string;
  name: string;
  image: string;
  /** Only once the shop has confirmed it — never a guess. */
  price?: string;
  wasPrice?: string;
  onPress: () => void;
};

const two = (n: number) => String(n).padStart(2, '0');

/**
 * One hand-picked piece on display between the home page's stories — shot
 * somewhere with character and shown big, like a page from a magazine's
 * fashion story: the photo on one side, its shop, name, price and a way to
 * buy on the other (`flipped` swaps the sides, so a run of them alternates).
 * Phones stack the photo above the words. The home page has no product feed;
 * this is a taste, and the piece opens its own product page.
 *
 * The photo and the words lift into place a beat apart as the piece is
 * scrolled to, and the photo pushes in under the pointer. `index` / `total`
 * number it ("02 / 06") the way a magazine numbers its plates.
 */
export function Showcase({
  piece,
  width,
  wide,
  pad,
  flipped = false,
  kicker = 'ON DISPLAY',
  index,
  total,
}: {
  piece?: ShowcasePiece;
  width: number;
  wide: boolean;
  /** Side padding, matching the page around it. */
  pad: number;
  flipped?: boolean;
  kicker?: string;
  /** Which piece of the run this is (0-based) and how many there are. */
  index?: number;
  total?: number;
}) {
  const s = useThemedStyles(makeStyles);
  if (!piece) return null;
  const inner = width - pad * 2;
  const imgW = wide ? Math.round(inner * 0.56) : inner;
  return (
    <View style={[s.block, { paddingHorizontal: pad, marginTop: wide ? 88 : 56 }]}>
      <View style={[s.feature, { flexDirection: wide ? (flipped ? 'row-reverse' : 'row') : 'column', gap: wide ? 64 : 20 }]}>
        <Reveal>
          <Pressable onPress={piece.onPress} accessibilityRole="link" accessibilityLabel={`${piece.brand}, ${piece.name}${piece.price ? `, ${piece.price}` : ''}`}>
            {({ hovered }) => (
              <HoverZoom active={hovered} scale={1.04} ms={1200} style={{ width: imgW, aspectRatio: 4 / 5, borderRadius: 4 }}>
                <Image source={{ uri: shopifySized(piece.image, 900) }} style={s.fill} contentFit="cover" />
              </HoverZoom>
            )}
          </Pressable>
        </Reveal>
        <Reveal delay={140} style={[s.text, wide && { flex: 1 }]}>
          {index !== undefined && total ? (
            <View style={s.plate}>
              <Text style={s.plateNum} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {two(index + 1)}
              </Text>
              <View style={s.plateRule} />
              <Text style={s.plateOf} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {two(total)}
              </Text>
            </View>
          ) : null}
          <Text style={s.kicker}>{kicker}</Text>
          <Text style={s.brand}>{piece.brand.toUpperCase()}</Text>
          <Text style={[s.name, { fontSize: TextSize.medium, lineHeight: wide ? 29 : 30 }]}>{piece.name}</Text>
          {piece.price ? (
            <View style={s.priceRow}>
              <Text style={[s.price, piece.wasPrice && s.priceSale]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {piece.price}
              </Text>
              {piece.wasPrice ? <Text style={s.was}>{piece.wasPrice}</Text> : null}
            </View>
          ) : null}
          <Button label="shop this piece" onPress={piece.onPress} size="lg" arrow role="link" accessibilityLabel={`shop ${piece.name}`} style={s.cta} />
        </Reveal>
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    block: { marginBottom: 8 },
    feature: { alignItems: 'center' },
    fill: { width: '100%', height: '100%' },
    text: { maxWidth: 520 },
    plate: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
    plateNum: { fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.red },
    plateRule: { width: 44, height: 2, backgroundColor: Brand.red },
    plateOf: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint },
    kicker: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1.2, color: c.textFaint, marginBottom: 14 },
    brand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, color: Brand.red },
    name: { fontFamily: Fonts.display, color: c.text, letterSpacing: -0.5, marginTop: 10 },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 14 },
    price: { fontFamily: Fonts.sansBold, fontSize: TextSize.medium, color: c.text },
    priceSale: { color: Brand.red },
    was: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textFaint, textDecorationLine: 'line-through' },
    cta: { marginTop: 26 },
  });
