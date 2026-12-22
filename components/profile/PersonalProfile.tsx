import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ArrowIcon, ExternalIcon, LockIcon, PlayIcon, PlusIcon, TrashIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { CountUp } from '@/components/motion/CountUp';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { Reveal } from '@/components/motion/Reveal';
import { ProductImage } from '@/components/ProductImage';
import { AccountLink } from '@/components/profile/AccountLink';
import { FitCard } from '@/components/profile/FitCard';
import { SiteFooter } from '@/components/SiteFooter';
import { TileVideo } from '@/components/TileVideo';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { openExternal } from '@/constants/links';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useProfile, type ProfilePost } from '@/contexts/ProfileContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useGridColumns, useIsWideWeb } from '@/hooks/useResponsive';

const PAGE_MAX = 1240;

function h(s: string): number {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0;
  return x;
}

/**
 * Your profile — three things about you, then the clothes you own.
 *
 *   - **your fit** (`FitCard`): the sizes that filter the shop. First and
 *     biggest, because it's the one thing here that changes what you see.
 *   - **your wardrobe**: how much you've saved, and the way to it.
 *   - **account** (`AccountLink`): exporting and erasing your data.
 *
 * Below them, "what you own": a private record of pieces you've actually
 * bought, as a wall of photos. A piece opens at its shop; the bin on it asks
 * once before removing it (the app also takes a long press).
 */
export default function PersonalProfile() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const { width: windowW } = useWindowDimensions();
  const { posts, removePost } = useProfile();
  const { items, categories } = useWardrobe();
  // The one piece whose bin has been pressed, waiting on "remove?".
  const [asking, setAsking] = useState<string | null>(null);

  const pad = wide ? 48 : 20;
  const cols = useGridColumns(2, 5);
  const gap = wide ? 16 : 10;
  const inner = Math.min(windowW, PAGE_MAX) - pad * 2;
  const colW = (inner - gap * (cols - 1)) / cols;

  const columns: ProfilePost[][] = Array.from({ length: cols }, () => []);
  posts.forEach((p, i) => columns[i % cols].push(p));

  const add = () => router.push('/profile-add');

  return (
    <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
      <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 56 : 28 }]}>
        <View style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)}>
          <Kicker>your profile</Kicker>
          <Display size={TextSize.large} color={Brand.red} style={s.title}>
            your closet
          </Display>
          <View style={s.statRow}>
            <LockIcon size={15} color={c.textDim} weight={2} />
            <Text style={s.stat}>
              {posts.length} {posts.length === 1 ? 'piece' : 'pieces'} · only on this device
            </Text>
          </View>
        </View>

        {/* Fit comes first — it's the thing that actually changes what you see
            in the feed, so it shouldn't be a line buried under account chrome. */}
        <View style={[s.dash, wide && s.dashWide, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 140)]}>
          <FitCard style={wide && s.dashFit} />
          <Pressable
            style={({ hovered, pressed }) => [s.card, wide && s.dashSide, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.cardHover, pressed && s.cardPressed]}
            onPress={() => router.push('/wardrobe')}
            accessibilityRole="button"
            accessibilityLabel={`your wardrobe, ${items.length} ${items.length === 1 ? 'thing' : 'things'} saved. opens your wardrobes`}>
            {({ hovered }) => (
              <>
                <View style={s.labelRow}>
                  <WardrobeIcon size={17} color={Brand.red} weight={2} />
                  <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    your wardrobe
                  </Text>
                  <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
                    <ArrowIcon size={16} color={Brand.red} weight={2.2} />
                  </View>
                </View>
                <CountUp value={items.length} ms={900} style={s.bigNumber} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} />
                <Text style={s.cardSub}>
                  {items.length === 0
                    ? 'nothing saved yet, tap the hanger on anything you like.'
                    : `${items.length === 1 ? 'thing' : 'things'} saved${categories.length ? ` across ${categories.length} ${categories.length === 1 ? 'wardrobe' : 'wardrobes'}` : ''}.`}
                </Text>
              </>
            )}
          </Pressable>
          <AccountLink style={wide && s.dashSide} />
        </View>

        {/* Hidden until it's finished (Sam, 9 Dec 2026): only shows once something's been added. */}
        {posts.length > 0 && (
        <View style={s.section}>
          <View style={[s.sectionHead, wide && s.sectionHeadWide]}>
            <View style={s.sectionWords}>
              <Kicker>bought and kept</Kicker>
              <Display size={TextSize.medium} color={c.text} style={s.sectionTitle}>
                what you own
              </Display>
            </View>
            {posts.length > 0 && (
              <Button label="add a piece" onPress={add} full={!wide} icon={(color) => <PlusIcon size={17} color={color} weight={2.2} />} accessibilityLabel="add a piece" />
            )}
          </View>

          {posts.length === 0 ? (
            <Reveal style={s.empty}>
              <View style={s.emptyMark}>
                <WardrobeIcon size={28} color={Brand.red} />
              </View>
              <Text style={s.emptyText}>
                keep a private record of what you’ve bought and where, photo or a quick outfit video, plus the link back to the shop. just for you.
              </Text>
              <Button label="add a piece" onPress={add} icon={(color) => <PlusIcon size={17} color={color} weight={2.2} />} style={s.centre} accessibilityLabel="add a piece" />
            </Reveal>
          ) : (
            <View style={[s.masonry, { gap }]}>
              {columns.map((col, ci) => (
                <View key={ci} style={{ width: colW, gap }}>
                  {col.map((p, pi) => {
                    const ph = Math.round(colW * (1.1 + (h(p.id) % 5) * 0.12));
                    const sure = asking === p.id;
                    return (
                      <View key={p.id} style={[s.post, enter({ opacity: 0, transform: 'translate3d(0, 16px, 0)' }, Dur.slow, stagger(pi * cols + ci, 50, 500))]}>
                        <Pressable
                          onPress={() => openExternal(p.productUrl, { label: p.title, track: { kind: 'buy', shop: p.brand, valueMinor: p.priceMinor } })}
                          onLongPress={() => removePost(p.id)}
                          accessible
                          accessibilityRole="button"
                          accessibilityLabel={`${p.brand}${p.price ? `, ${p.price}` : ''}${p.video ? ', has a video' : ''}${p.note ? `. ${p.note}` : ''}`}
                          accessibilityHint="opens the shop in your browser"
                          accessibilityActions={[{ name: 'remove', label: 'remove this piece' }]}
                          onAccessibilityAction={(e) => {
                            if (e.nativeEvent.actionName === 'remove') removePost(p.id);
                          }}>
                          {({ hovered }) => (
                            <>
                              <HoverZoom active={hovered} scale={1.05} style={{ width: colW, height: ph }}>
                                <ProductImage listing={p} style={{ width: colW, height: ph }} iconSize={26} />
                                {!!p.video && <TileVideo url={p.video} />}
                              </HoverZoom>
                              <LinearGradient colors={['rgba(20,10,10,0)', 'rgba(20,10,10,0.72)']} style={s.postScrim} pointerEvents="none" />
                              {!!p.video && (
                                <View style={s.vBadge} importantForAccessibility="no">
                                  <PlayIcon size={16} color={Brand.red} weight={2} />
                                </View>
                              )}
                              <View style={s.postInfo} importantForAccessibility="no-hide-descendants">
                                <View style={s.postLine}>
                                  <Text style={s.postBrand} numberOfLines={1}>
                                    {p.brand.toLowerCase()}
                                    {p.price ? ` · ${p.price}` : ''}
                                  </Text>
                                  <View style={[s.postGo, transition('opacity, transform', Dur.base, Ease.out), hovered && s.postGoOn]}>
                                    <ExternalIcon size={14} color={Brand.offWhite} weight={2.2} />
                                  </View>
                                </View>
                                {!!p.note && (
                                  <Text style={s.postNote} numberOfLines={2}>
                                    {p.note}
                                  </Text>
                                )}
                              </View>
                            </>
                          )}
                        </Pressable>
                        {/* Beside the photo's button, not inside it. One press asks; the second removes. */}
                        {sure ? (
                          <View style={[s.ask, enter({ opacity: 0 }, Dur.fast)]}>
                            <Text style={s.askText}>remove this piece?</Text>
                            <Button label="remove" onPress={() => removePost(p.id)} variant="onRed" size="sm" style={s.centre} accessibilityLabel={`yes, remove ${p.title}`} />
                            <Pressable onPress={() => setAsking(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="keep it">
                              {({ hovered }) => <Text style={[s.keep, hovered && s.keepHover]}>keep it</Text>}
                            </Pressable>
                          </View>
                        ) : (
                          <Pressable
                            onPress={() => setAsking(p.id)}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={`remove ${p.title} from your closet`}
                            style={({ hovered, pressed }) => [s.bin, transition('transform, background-color', Dur.fast), hovered && s.binHover, pressed && s.binPressed]}>
                            <TrashIcon size={16} color={Brand.red} />
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>
        )}
      </View>
      {Platform.OS === 'web' && <SiteFooter />}
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    page: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingBottom: 72 },
    title: { marginTop: 10 },
    statRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
    stat: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },

    dash: { marginTop: 28, gap: 16 },
    dashWide: { flexDirection: 'row', alignItems: 'stretch', marginTop: 40, gap: 20 },
    dashFit: { flex: 1.5 },
    dashSide: { flex: 1 },
    card: { padding: 24, borderRadius: 22, backgroundColor: c.card, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', ...web({ cursor: 'pointer' }) },
    cardHover: { transform: [{ translateY: -3 }], boxShadow: '0 18px 40px rgba(30,27,24,0.10)' },
    cardPressed: { transform: [{ scale: 0.99 }] },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: Brand.red, textTransform: 'uppercase' },
    arrowGo: { transform: [{ translateX: 4 }] },
    // The count, in the logo's own face.
    bigNumber: { fontFamily: Fonts.display, fontSize: TextSize.large, lineHeight: 59, color: Brand.red, marginTop: 10 },
    cardSub: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.textDim, marginTop: 2 },

    section: { marginTop: 56 },
    sectionHead: { gap: 16 },
    sectionHeadWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    sectionWords: { flexShrink: 1 },
    sectionTitle: { marginTop: 8 },

    empty: { alignItems: 'center', gap: 16, marginTop: 24, paddingVertical: 52, paddingHorizontal: 24, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong },
    emptyMark: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    emptyText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, textAlign: 'center', lineHeight: 20, maxWidth: 460 },
    centre: { alignSelf: 'center' },

    masonry: { flexDirection: 'row', marginTop: 24 },
    post: { borderRadius: 8, overflow: 'hidden', backgroundColor: c.card },
    postScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
    postInfo: { position: 'absolute', left: 12, right: 12, bottom: 11, gap: 3 },
    postLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    postBrand: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.offWhite },
    postGo: { opacity: 0, transform: [{ translateX: -4 }] },
    postGoOn: { opacity: 1, transform: [{ translateX: 0 }] },
    postNote: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: Brand.offWhite, opacity: 0.85, lineHeight: 19 },
    vBadge: { position: 'absolute', top: 10, left: 10, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.offWhite },
    bin: { position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.offWhite, ...web({ cursor: 'pointer' }) },
    binHover: { backgroundColor: c.accentSoft, transform: [{ scale: 1.08 }] },
    binPressed: { transform: [{ scale: 0.92 }] },
    ask: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12, backgroundColor: 'rgba(200,36,43,0.94)' },
    askText: { fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.offWhite, textAlign: 'center' },
    keep: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.offWhite, textTransform: 'uppercase', paddingVertical: 4 },
    keepHover: { textDecorationLine: 'underline' },
  });
