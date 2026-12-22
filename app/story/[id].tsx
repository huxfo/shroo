import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorScreen } from '@/components/ErrorScreen';
import { ArrowIcon, ExternalIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { Reveal } from '@/components/motion/Reveal';
import { Shade } from '@/components/motion/Shade';
import { PieceRail } from '@/components/product/PieceRail';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { browseProducts, type Product } from '@/constants/catalog';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { allStories, moreStories, storyById, type Story } from '@/constants/editorial/stories';
import { openExternal } from '@/constants/links';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogIndexReady } from '@/hooks/useCatalogIndexReady';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { usePageTitle } from '@/constants/pageTitle';
import { shopifySized } from '@/constants/imageProxy';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** One page per story in the static web export. */
export function generateStaticParams(): { id: string }[] {
  return allStories().map((st) => ({ id: st.id }));
}

const MANCHESTER_LABELS = new Set(SHOPIFY_STORES.filter((st) => st.city === 'Manchester').map((st) => st.brand));
const SHOP_COUNT = 8;
const PAGE_MAX = 1240;

/**
 * Pieces to go with a story: a shop's own story shows that shop's clothes;
 * a Manchester culture story shows Manchester labels. Which pieces is fixed
 * per story (seeded by its id), so the page reads the same on every visit.
 */
function shopTheStory(story: Story): Product[] {
  const all = browseProducts({ limit: 8000 });
  const own = all.filter((p) => p.brand === story.brand);
  const pool = own.length >= 4 ? own : all.filter((p) => MANCHESTER_LABELS.has(p.brand));
  let seed = 0;
  for (const ch of story.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const start = pool.length ? seed % pool.length : 0;
  const picked: Product[] = [];
  const perBrand = new Map<string, number>();
  for (let i = 0; i < pool.length && picked.length < SHOP_COUNT; i++) {
    const p = pool[(start + i * 7) % pool.length];
    // Several labels side by side, unless the story is one shop's own.
    if (pool !== own && (perBrand.get(p.brand) ?? 0) >= 2) continue;
    if (picked.includes(p)) continue;
    perBrand.set(p.brand, (perBrand.get(p.brand) ?? 0) + 1);
    picked.push(p);
  }
  return picked;
}

const longDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : undefined;

/**
 * A story's own page on Shroo. Only what the source shares publicly — the
 * cover, headline and a short excerpt — clearly credited, with the full
 * piece one tap away on the publisher's site. Then what Shroo adds: pieces
 * to shop that go with it, and more stories.
 *
 * Top to bottom: the cover across the whole page with the headline on it
 * (the same treatment as the cover story on the home page, so arriving here
 * from there feels like the photo simply opened up); the excerpt beside one
 * unmissable red button out to the full story and a card saying whose it
 * is; a rail of pieces; more stories.
 */
export default function StoryPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const story = storyById(String(id ?? ''));
  usePageTitle(story?.title);
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const wide = useIsWideWeb();
  const pad = wide ? 48 : 20;
  const ready = useCatalogIndexReady();
  const { savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();
  const { verify, resolve } = useLiveProducts();

  const pieces = useMemo(() => (ready && story ? shopTheStory(story) : []), [ready, story]);
  const more = useMemo(() => (story ? moreStories(story, wide ? 3 : 4) : []), [story, wide]);
  const pieceIds = pieces.map((p) => p.id).join(',');
  useEffect(() => {
    if (pieceIds) verify(pieceIds.split(','));
  }, [pieceIds, verify]);

  if (!story) {
    return (
      <ErrorScreen
        variant="notFound"
        title="this story isn’t on shroo any more"
        message="stories come and go as the shops and magazines publish new ones. the latest are on the home page."
        onHome={() => router.replace('/')}
        homeLabel="back to shroo"
      />
    );
  }

  const read = () => openExternal(story.url, { label: story.title });
  const date = longDate(story.published);
  const ownShop = pieces.length > 0 && pieces.every((p) => p.brand === story.brand);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Stack.Screen options={{ title: `${story.title} · Shroo` }} />

      {/* The cover: the photo eases back from a slight close-up as the page opens. */}
      <View style={[s.cover, wide ? s.coverWide : s.coverPhone]}>
        <View style={[s.fill, enter({ transform: 'scale(1.07)' }, 2200, 0, Ease.out)]}>
          <Image source={{ uri: shopifySized(story.image, 1400) }} style={s.fill} contentFit="cover" accessibilityIgnoresInvertColors />
        </View>
        <Shade opacity={0.78} from={0.2} rgb="0,0,0" />
        <View style={s.coverText}>
          <View style={[s.coverInner, { paddingHorizontal: pad, paddingBottom: wide ? 48 : 24 }, enter({ opacity: 0, transform: 'translate3d(0, 22px, 0)' }, Dur.reveal, 120)]}>
            <Text style={s.coverKicker} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {story.manchester ? 'MANCHESTER · ' : 'STORIES · '}
              {story.brand.toUpperCase()}
            </Text>
            <Text style={[s.headline, wide ? s.headlineWide : s.headlinePhone]} accessibilityRole="header">
              {story.title}
            </Text>
          </View>
        </View>
      </View>

      <View style={[s.page, { paddingHorizontal: pad }]}>
        <View style={[s.lead, wide && s.leadWide, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 240)]}>
          <View style={s.words}>
            {story.excerpt ? <Text style={[s.excerpt, wide && s.excerptWide]}>{story.excerpt}</Text> : null}
            <Button
              // A phone has no room for the publisher's name on the button; the card below says it.
              label={wide ? `read the full story on ${story.brand}` : 'read the full story'}
              accessibilityLabel={`read the full story on ${story.brand}`}
              onPress={read}
              size="lg"
              full={!wide}
              trailing={(color) => <ExternalIcon size={18} color={color} weight={2.2} />}
              role="link"
              accessibilityHint="opens the publisher’s own site"
              style={story.excerpt ? s.readGap : undefined}
            />
          </View>

          {/* Whose story it is — said once, plainly, beside the way out to it. */}
          <View style={[s.source, wide && s.sourceWide]}>
            <Text style={s.sourceLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              the story is from
            </Text>
            <Text style={s.sourceName}>{story.brand}</Text>
            {date ? <Text style={s.sourceDate}>published {date}</Text> : null}
            <Text style={s.credit}>words and pictures belong to {story.brand}. shroo shares the headline and links to the original.</Text>
          </View>
        </View>
      </View>

      {pieces.length > 0 && (
        <View style={s.rail}>
          <PieceRail
            kicker="to go with it"
            title={ownShop ? `shop ${story.brand}` : 'shop manchester labels'}
            items={pieces.map(resolve)}
            wide={wide}
            pad={pad}
            savedIds={savedIds}
            onOpen={(p) => router.push({ pathname: '/listing/[id]', params: { id: p.id } })}
            onToggleSave={(p) => saveToWardrobe(p)}
            seeAll={{ label: 'shop everything', onPress: () => router.push('/shop/all') }}
          />
        </View>
      )}

      {more.length > 0 && (
        <View style={[s.page, s.more, { paddingHorizontal: pad }]}>
          <Reveal>
            <Kicker>keep reading</Kicker>
            <Display size={TextSize.medium} color={c.text} style={s.moreTitle}>
              {story.manchester ? 'more from manchester' : 'more stories'}
            </Display>
          </Reveal>
          <View style={[s.grid, wide && s.gridWide]}>
            {more.map((st, i) => (
              <Reveal key={st.id} delay={i * 80} style={wide ? s.cellWide : s.cell}>
                <Pressable onPress={() => router.push({ pathname: '/story/[id]', params: { id: st.id } })} accessibilityRole="link" accessibilityLabel={st.title} style={web({ cursor: 'pointer' })}>
                  {({ hovered }) => (
                    <>
                      <HoverZoom active={hovered} style={s.cardPhoto}>
                        <Image source={{ uri: shopifySized(st.image, 800) }} style={s.fill} contentFit="cover" />
                      </HoverZoom>
                      <Text style={s.cardMeta} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                        {st.brand}
                      </Text>
                      <Text style={[s.cardTitle, wide && s.cardTitleWide, transition('color', Dur.base), hovered && s.red]} numberOfLines={3}>
                        {st.title}
                      </Text>
                      <View style={s.cardRead}>
                        <Text style={s.cardReadText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          read
                        </Text>
                        <View style={[transition('transform', Dur.base, Ease.out), hovered && s.nudge]}>
                          <ArrowIcon size={15} color={Brand.red} weight={2.2} />
                        </View>
                      </View>
                    </>
                  )}
                </Pressable>
              </Reveal>
            ))}
          </View>
        </View>
      )}
      <SiteFooter />
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { flexGrow: 1 },
    fill: { width: '100%', height: '100%' },
    red: { color: Brand.red },
    page: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },

    cover: { width: '100%', overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: c.bgSunk },
    coverWide: { height: 620 },
    coverPhone: { aspectRatio: 4 / 5, maxHeight: 560 },
    coverText: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
    coverInner: { width: '100%', maxWidth: PAGE_MAX },
    coverKicker: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1.2, color: '#fff', marginBottom: 12 },
    // Capitals by style, not by changing the words — the tab title and a screen reader keep the story's own casing.
    headline: { fontFamily: Fonts.display, color: '#fff', letterSpacing: -1, textTransform: 'uppercase' },
    headlineWide: { fontSize: TextSize.large, lineHeight: 56, maxWidth: 1080 },
    headlinePhone: { fontSize: TextSize.medium, lineHeight: 30 },

    lead: { paddingTop: 28, gap: 28 },
    leadWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 72, paddingTop: 56 },
    words: { flex: 1, minWidth: 0 },
    excerpt: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.text },
    excerptWide: { fontSize: TextSize.medium, lineHeight: 33, maxWidth: 720 },
    readGap: { marginTop: 28 },
    source: { backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    sourceWide: { width: 340, padding: 28 },
    sourceLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: Brand.red },
    sourceName: { fontFamily: Fonts.display, fontSize: TextSize.medium, lineHeight: 33, color: c.text, marginTop: 8 },
    sourceDate: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, marginTop: 4 },
    credit: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textFaint, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },

    rail: { marginTop: 72 },
    more: { marginTop: 72, paddingBottom: 40 },
    moreTitle: { marginTop: 6 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 28, marginTop: 24 },
    gridWide: { flexWrap: 'nowrap', columnGap: 24, marginTop: 32 },
    cell: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
    cellWide: { flex: 1, minWidth: 0 },
    cardPhoto: { width: '100%', aspectRatio: 4 / 3 },
    cardMeta: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.red, textTransform: 'uppercase', marginTop: 12 },
    cardTitle: { fontFamily: Fonts.display, fontSize: TextSize.small, lineHeight: 18, color: c.text, marginTop: 4 },
    cardTitleWide: { fontSize: TextSize.small, lineHeight: 18 },
    cardRead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    cardReadText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.text },
    nudge: { transform: [{ translateX: 5 }] },
  });
