import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ArrowIcon, BackIcon, CloseIcon, ExpandIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import type { Icon } from '@/constants/catalog';
import { shopifySized } from '@/constants/imageProxy';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

type Pictured = { image: string; tileColor?: string; icon: Icon; title: string };

/** How far the photo pushes in under the pointer. */
const ZOOM = 1.9;
const THUMB_W = 64;
const THUMB_GAP = 14;

/** The room the thumbnail strip takes beside the stage, so a page can plan around it. */
export const thumbsWidth = (photos: number) => (photos > 1 ? THUMB_W + THUMB_GAP : 0);

const two = (n: number) => String(n).padStart(2, '0');

/**
 * A product's photos on a wide screen: a strip of thumbnails down the left
 * and one big, clean stage. Nothing here needs explaining —
 *
 *   - point at a thumbnail (or press ← / →, or the round arrows) and the
 *     stage crossfades to that photo;
 *   - move the pointer over the stage and the photo pushes in under it, so
 *     you can look at a seam or a print without leaving the page;
 *   - click and it opens full-screen.
 *
 * The zoom is written straight onto the DOM node, so following the pointer
 * never re-renders anything. Mouse only: a finger scrolls instead.
 */
export function Gallery({
  listing,
  photos,
  index,
  onIndex,
  width,
  height,
}: {
  listing: Pictured;
  photos: string[];
  index: number;
  onIndex: (i: number) => void;
  /** The stage's box — the thumbnails sit outside it, to its left. */
  width: number;
  height: number;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const layer = useRef<View>(null);
  const [lightbox, setLightbox] = useState(false);
  const many = photos.length > 1;
  const step = useCallback((dir: 1 | -1) => onIndex((index + dir + photos.length) % photos.length), [index, onIndex, photos.length]);

  // ← / → turn the photos, unless someone is typing or working a control that
  // uses the arrows itself (the size chips).
  useEffect(() => {
    if (Platform.OS !== 'web' || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || el.getAttribute?.('role') === 'radio')) return;
      step(e.key === 'ArrowRight' ? 1 : -1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [many, step]);

  const zoom = (clientX: number, clientY: number, target: unknown, pointerType?: string) => {
    const node = layer.current as unknown as HTMLElement | null;
    const frame = target as HTMLElement | null;
    if (!node || !frame?.getBoundingClientRect || (pointerType && pointerType !== 'mouse')) return;
    const r = frame.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
    node.style.transformOrigin = `${x.toFixed(1)}% ${y.toFixed(1)}%`;
    node.style.transform = `scale(${ZOOM})`;
  };
  const settle = () => {
    const node = layer.current as unknown as HTMLElement | null;
    if (node) node.style.transform = '';
  };

  return (
    <View style={s.row}>
      {many && (
        <ScrollView style={[s.thumbs, { maxHeight: height }]} contentContainerStyle={s.thumbsList} showsVerticalScrollIndicator={false}>
          {photos.map((uri, i) => (
            <Pressable
              key={uri}
              onPress={() => onIndex(i)}
              onHoverIn={() => onIndex(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: i === index }}
              accessibilityLabel={`photo ${i + 1} of ${photos.length}`}
              style={[s.thumb, transition('border-color, opacity', Dur.base), i === index ? s.thumbOn : s.thumbOff]}>
              <Image source={{ uri: shopifySized(uri, 200) }} style={s.fill} contentFit="cover" accessibilityLabel="" alt="" />
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={[s.stage, { width, height }, enter({ opacity: 0, transform: 'scale(0.985)' }, Dur.reveal)]}>
        <View
          style={s.fill}
          onPointerMove={(e) => zoom(e.nativeEvent.clientX, e.nativeEvent.clientY, e.currentTarget, e.nativeEvent.pointerType)}
          onPointerLeave={settle}>
          <Pressable style={[s.fill, web({ cursor: 'zoom-in' })]} onPress={() => setLightbox(true)} accessibilityRole="button" accessibilityLabel="open the photo full screen">
            <View ref={layer} style={[s.fill, transition('transform', 320, Ease.out)]}>
              {photos.map((uri, i) => (
                <View key={uri} style={[StyleSheet.absoluteFill, transition('opacity', Dur.slow, Ease.inOut), { opacity: i === index ? 1 : 0 }]} pointerEvents="none">
                  <ProductImage listing={{ image: uri, tileColor: listing.tileColor, icon: listing.icon }} style={[s.fill, { backgroundColor: c.card }]} iconSize={72} contentFit="contain" priority={i === 0 ? 'high' : 'normal'} maxWidth={1200} alt={`${listing.title}, photo ${i + 1} of ${photos.length}`} />
                </View>
              ))}
            </View>
          </Pressable>
        </View>

        {many && (
          <>
            <RoundArrow dir={-1} onPress={() => step(-1)} style={s.arrowLeft} />
            <RoundArrow dir={1} onPress={() => step(1)} style={s.arrowRight} />
            <View style={s.count} pointerEvents="none" accessible accessibilityRole="text" accessibilityLabel={`photo ${index + 1} of ${photos.length}`}>
              <Text style={s.countNow} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {two(index + 1)}
              </Text>
              <View style={s.countRule} />
              <Text style={s.countAll} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {two(photos.length)}
              </Text>
            </View>
          </>
        )}
        <View style={s.hint} pointerEvents="none">
          <ExpandIcon size={14} color={c.textDim} weight={2} />
          <Text style={s.hintText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            click to enlarge
          </Text>
        </View>
      </View>

      <Lightbox open={lightbox} onClose={() => setLightbox(false)} listing={listing} photos={photos} index={index} onIndex={onIndex} onStep={step} />
    </View>
  );
}

/** A round off-white arrow laid over a photo; fills red under the pointer. */
function RoundArrow({ dir, onPress, style }: { dir: 1 | -1; onPress: () => void; style?: object }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'previous photo' : 'next photo'}
      style={({ hovered, pressed }) => [s.arrow, style, transition('background-color, transform', Dur.base, Ease.out), hovered && s.arrowHover, pressed && s.arrowPressed]}>
      {({ hovered }) => (dir < 0 ? <BackIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} /> : <ArrowIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} />)}
    </Pressable>
  );
}

/**
 * The photo, as big as the window allows, on plain off-white — close with
 * the ✕, Esc, or a click on the empty space; the arrows and the strip along
 * the bottom still turn the photos.
 */
function Lightbox({
  open,
  onClose,
  listing,
  photos,
  index,
  onIndex,
  onStep,
}: {
  open: boolean;
  onClose: () => void;
  listing: Pictured;
  photos: string[];
  index: number;
  onIndex: (i: number) => void;
  onStep: (dir: 1 | -1) => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const many = photos.length > 1;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.lightbox} accessibilityViewIsModal>
        <Pressable style={s.lightboxStage} onPress={onClose} accessibilityRole="button" accessibilityLabel="close the photo">
          <Image key={photos[index]} source={{ uri: shopifySized(photos[index], 1600) }} style={s.fill} contentFit="contain" transition={160} accessibilityLabel={`${listing.title}, photo ${index + 1} of ${photos.length}`} />
        </Pressable>
        {many && (
          <>
            <RoundArrow dir={-1} onPress={() => onStep(-1)} style={s.lightboxLeft} />
            <RoundArrow dir={1} onPress={() => onStep(1)} style={s.lightboxRight} />
            <View style={s.lightboxStrip}>
              {photos.map((uri, i) => (
                <Pressable
                  key={uri}
                  onPress={() => onIndex(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: i === index }}
                  accessibilityLabel={`photo ${i + 1} of ${photos.length}`}
                  style={[s.thumb, s.thumbSmall, transition('border-color, opacity', Dur.base), i === index ? s.thumbOn : s.thumbOff]}>
                  <Image source={{ uri }} style={s.fill} contentFit="cover" accessibilityLabel="" alt="" />
                </Pressable>
              ))}
            </View>
          </>
        )}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="close"
          style={({ hovered, pressed }) => [s.arrow, s.close, transition('background-color, transform', Dur.base, Ease.out), hovered && s.arrowHover, pressed && s.arrowPressed]}>
          {({ hovered }) => <CloseIcon size={19} color={hovered ? Brand.offWhite : c.text} weight={2} />}
        </Pressable>
      </View>
    </Modal>
  );
}

/**
 * The same photos on a phone: one per screen-width, swiped sideways, with a
 * row of marks along the bottom showing which you're on.
 */
export function SwipeGallery({
  listing,
  photos,
  index,
  onIndex,
  width,
  height,
}: {
  listing: Pictured;
  photos: string[];
  index: number;
  onIndex: (i: number) => void;
  width: number;
  height: number;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { fontScale } = useWindowDimensions();
  // Tracks the photo while the swipe is still moving, not just when it settles
  // — on the web a swipe often never fires a momentum-end event at all.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (i !== index) onIndex(i);
  };
  const pictured = (uri: string) => ({ image: uri, tileColor: listing.tileColor, icon: listing.icon });

  if (photos.length < 2) {
    return (
      <View style={[s.swipe, { width, height }]}>
        <ProductImage listing={pictured(photos[0])} style={[s.fill, { backgroundColor: c.card }]} iconSize={72} contentFit="contain" priority="high" retryable maxWidth={1000} alt={listing.title} />
      </View>
    );
  }
  return (
    <View style={[s.swipe, { width, height }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        onMomentumScrollEnd={onScroll}
        scrollEventThrottle={16}
        accessibilityLabel={`${photos.length} product photos, swipe to browse`}>
        {photos.map((uri, i) => (
          <ProductImage key={uri} listing={pictured(uri)} style={{ width, height, backgroundColor: c.card }} iconSize={72} contentFit="contain" priority={i === 0 ? 'high' : 'normal'} maxWidth={1000} alt={`${listing.title}, photo ${i + 1} of ${photos.length}`} />
        ))}
      </ScrollView>
      {/* One mark per photo; the one on screen is long and red. */}
      <View style={s.marks} accessible accessibilityRole="text" accessibilityLabel={`photo ${index + 1} of ${photos.length}`}>
        {photos.map((uri, i) => (
          <View key={uri} style={[s.mark, transition('width, background-color', Dur.base), i === index && s.markOn]} />
        ))}
      </View>
      {fontScale < 1.4 && (
        <View style={s.swipeCount} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Text style={s.swipeCountText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {index + 1} / {photos.length}
          </Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: THUMB_GAP },
    fill: { width: '100%', height: '100%' },

    thumbs: { width: THUMB_W, flexGrow: 0, ...web({ scrollbarWidth: 'none' }) },
    thumbsList: { gap: 10 },
    thumb: { width: THUMB_W, height: Math.round(THUMB_W * 1.25), borderRadius: 4, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1.5, ...web({ cursor: 'pointer' }) },
    thumbSmall: { width: 48, height: 60 },
    thumbOn: { borderColor: Brand.red },
    thumbOff: { borderColor: 'transparent', opacity: 0.72 },

    stage: { borderRadius: 6, overflow: 'hidden', backgroundColor: c.card },
    arrow: {
      position: 'absolute',
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(247,243,236,0.94)',
      boxShadow: '0 2px 12px rgba(30,27,24,0.12)',
      ...web({ cursor: 'pointer' }),
    },
    arrowLeft: { left: 14, top: '50%', marginTop: -22 },
    arrowRight: { right: 14, top: '50%', marginTop: -22 },
    arrowHover: { backgroundColor: Brand.red },
    arrowPressed: { transform: [{ scale: 0.92 }] },
    count: { position: 'absolute', left: 16, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(247,243,236,0.94)', borderRadius: 999, paddingHorizontal: 12, height: 30 },
    countNow: { fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.red, paddingTop: 2 },
    countRule: { width: 18, height: 1.5, backgroundColor: Brand.red },
    countAll: { fontFamily: Fonts.display, fontSize: TextSize.small, color: c.textDim, paddingTop: 2 },
    hint: { position: 'absolute', right: 16, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(247,243,236,0.94)', borderRadius: 999, paddingHorizontal: 12, height: 30 },
    hintText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.4, color: c.textDim },

    lightbox: { flex: 1, backgroundColor: Brand.offWhite },
    lightboxStage: { flex: 1, margin: 24, marginBottom: 100, ...web({ cursor: 'zoom-out' }) },
    lightboxLeft: { left: 24, top: '50%', marginTop: -60 },
    lightboxRight: { right: 24, top: '50%', marginTop: -60 },
    lightboxStrip: { position: 'absolute', left: 0, right: 0, bottom: 20, flexDirection: 'row', justifyContent: 'center', gap: 8 },
    close: { right: 24, top: 24 },

    swipe: { backgroundColor: c.card },
    marks: { position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    mark: { width: 7, height: 4, borderRadius: 2, backgroundColor: 'rgba(30,27,24,0.22)' },
    markOn: { width: 22, backgroundColor: Brand.red },
    swipeCount: { position: 'absolute', right: 12, top: 12, backgroundColor: 'rgba(247,243,236,0.94)', borderRadius: 999, paddingHorizontal: 10, height: 26, justifyContent: 'center' },
    swipeCountText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: c.text },
  });
