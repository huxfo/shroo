import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ExternalIcon, PlayIcon, TrashIcon } from '@/components/icons/ShrooIcons';
import { Col, GUTTER, Row, WordLink, Words } from '@/components/grid/Grid';
import { PageHead, Sections } from '@/components/grid/Page';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { TileVideo } from '@/components/TileVideo';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { openExternal } from '@/constants/links';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useAccount } from '@/contexts/AuthContext';
import { useProfile, type ProfilePost } from '@/contexts/ProfileContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useGridColumns, useIsWideWeb } from '@/hooks/useResponsive';

function h(s: string): number {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0;
  return x;
}

/**
 * Your profile — three things about you, then the clothes you own.
 *
 *   - **your sizes**: the ones that filter the shop, first because they're the
 *     one thing here that changes what you see.
 *   - **your wardrobe**: how much you've saved, and the way to it.
 *   - **account**: signing in, exporting and erasing your data.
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
  const { sizes } = useStylePreferences();
  const account = useAccount();
  const signedIn = account.status === 'authenticated';
  const facts = [
    (sizes.letter || sizes.uk) && `clothes ${[sizes.letter, sizes.uk && `uk ${sizes.uk}`].filter(Boolean).join(', ')}`,
    sizes.jeansWaist && `jeans ${sizes.jeansLeg ? `${sizes.jeansWaist}/${sizes.jeansLeg}` : `waist ${sizes.jeansWaist}`}`,
    sizes.shoe && `shoes uk ${sizes.shoe}`,
  ].filter((f): f is string => !!f);
  // The one piece whose bin has been pressed, waiting on "remove?".
  const [asking, setAsking] = useState<string | null>(null);

  const pad = GUTTER;
  const cols = useGridColumns(2, 5);
  const gap = GUTTER;
  const inner = windowW - pad * 2;
  const colW = (inner - gap * (cols - 1)) / cols;

  const columns: ProfilePost[][] = Array.from({ length: cols }, () => []);
  posts.forEach((p, i) => columns[i % cols].push(p));

  const add = () => router.push('/profile-add');

  // Three things about you, a third of the page each.
  const about = [
    <Col key="sizes" span={2} rule>
      <WordLink bold onPress={() => router.push('/style')}>
        your sizes
      </WordLink>
      {facts.length ? facts.map((f) => <Words key={f}>{f}</Words>) : <Words>tap the sizes you usually wear. every piece then shows whether yours is in stock.</Words>}
    </Col>,
    <Col key="wardrobe" span={2} rule>
      <WordLink bold onPress={() => router.push('/wardrobe')}>
        your wardrobe
      </WordLink>
      <Words>
        {items.length === 0
          ? 'nothing saved yet, tap save on anything you like.'
          : `${items.length} ${items.length === 1 ? 'piece' : 'pieces'} saved${categories.length ? ` across ${categories.length} ${categories.length === 1 ? 'wardrobe' : 'wardrobes'}` : ''}.`}
      </Words>
    </Col>,
    <Col key="account" span={2} rule>
      <WordLink bold onPress={() => router.push('/account')} hint="opens account settings">
        {signedIn ? (account.email ?? 'account') : account.configured ? 'sign in' : 'account and data'}
      </WordLink>
      <Words>{signedIn ? 'your wardrobes are saved to your profile, on any device.' : account.configured ? 'keep your wardrobes on any device. we email you a code, no password.' : 'export a copy of everything you’ve saved, or erase it from this device.'}</Words>
    </Col>,
  ];

  return (
    <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
      <PageHead title="your closet" intro={posts.length ? `${posts.length} ${posts.length === 1 ? 'piece' : 'pieces'} you own, only on this device.` : signedIn ? 'saved to your profile.' : 'only on this device.'} />
      <Sections>{wide ? <Row>{about}</Row> : about.map((x) => <Row key={x.key}>{x}</Row>)}</Sections>
      <View style={[s.page, { paddingHorizontal: pad }]}>
        {/* Hidden until it's finished (Sam, 9 Dec 2026): only shows once something's been added. */}
        {posts.length > 0 && (
        <View style={s.section}>
          <View style={[s.sectionHead, wide && s.sectionHeadWide]}>
            <View style={s.sectionWords}>
              <Display size={TextSize.medium} color={c.text} style={s.sectionTitle}>
                what you own
              </Display>
            </View>
            {posts.length > 0 && (
              <Button label="add a piece" onPress={add} full={!wide} accessibilityLabel="add a piece" />
            )}
          </View>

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
    page: { width: '100%' },
    section: { marginTop: 56 },
    sectionHead: { gap: 16 },
    sectionHeadWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    sectionWords: { flexShrink: 1 },
    sectionTitle: { marginTop: 8 },

    centre: { alignSelf: 'center' },

    masonry: { flexDirection: 'row', marginTop: 24 },
    post: { overflow: 'hidden', backgroundColor: c.card },
    postScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
    postInfo: { position: 'absolute', left: 12, right: 12, bottom: 11, gap: 3 },
    postLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    postBrand: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.offWhite },
    postGo: { opacity: 0, transform: [{ translateX: -4 }] },
    postGoOn: { opacity: 1, transform: [{ translateX: 0 }] },
    postNote: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: Brand.offWhite, opacity: 0.85, lineHeight: 19 },
    vBadge: { position: 'absolute', top: 10, left: 10, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.offWhite },
    bin: { position: 'absolute', top: 8, right: 8, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.offWhite, ...web({ cursor: 'pointer' }) },
    binHover: { backgroundColor: c.accentSoft, transform: [{ scale: 1.08 }] },
    binPressed: { transform: [{ scale: 0.92 }] },
    ask: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12, backgroundColor: 'rgba(200,36,43,0.94)' },
    askText: { fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.offWhite, textAlign: 'center' },
    keep: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.offWhite, paddingVertical: 4 },
    keepHover: { textDecorationLine: 'underline' },
  });
