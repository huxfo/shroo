import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { router } from 'expo-router';

import { LoopVideo } from '@/components/editorial/LoopVideo';
import { Showcase, type ShowcasePiece } from '@/components/editorial/Showcase';
import { CategoryRail, type RailCategory } from '@/components/home/CategoryRail';
import { ClosingBand } from '@/components/home/ClosingBand';
import { HeroPanels } from '@/components/home/HeroPanels';
import { SearchBand } from '@/components/home/SearchBand';
import { StatsStrip } from '@/components/home/StatsStrip';
import { Ticker } from '@/components/home/Ticker';
import { ArrowLabel } from '@/components/motion/ArrowLabel';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { Marquee } from '@/components/motion/Marquee';
import { Reveal } from '@/components/motion/Reveal';
import { Shade } from '@/components/motion/Shade';
import { PieceRail } from '@/components/product/PieceRail';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import type { Product } from '@/constants/catalog';
import type { Story } from '@/constants/editorial/stories';
import { Dur, stagger, transition } from '@/constants/motion';
import { Brand, Fonts, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { headingLevel } from '@/constants/a11y';
import { PITCH } from '@/constants/positioning';
import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';

/** Every story opens its own Shroo page (`app/story/[id].tsx`). */
export const readStory = (st: Story) => router.push({ pathname: '/story/[id]', params: { id: st.id } });


export type Panel = { label: string; image?: string; onPress: () => void };

/**
 * The home page — the shop's front door, then the magazine. There's no
 * product feed here: browsing is about holding attention, so it's the ways
 * in (women | men, search, categories), then stories (with a strong
 * Manchester accent) and a handful of hand-picked pieces on display between
 * them, shown big. Every listing lives on the shop pages, which are never
 * more than one tap away.
 *
 *   ticker → women | men → search + trending → a rail of listings → the numbers
 *   → shop by category → "explore our culture" → cover story → piece
 *   → features 02–04 → piece → made in Manchester (labels, then the city's
 *   culture) → piece → a second rail of listings → the journal, in thirds,
 *   with a piece after each → back to the shop
 * Six pieces on display, each on its own and large, alternating sides, and
 * two rails of listings — every one of them opens its product page, and says
 * so ("view piece"), so the way from here to something you can buy is never
 * more than one obvious tap.
 *
 * On a phone it's the same page, pared right back so it never feels
 * crowded: no ticker, numbers, film, second rail or Manchester stories, one
 * piece on display instead of six, and only the first part of the journal.
 *
 * It moves, quietly: the ticker and the Manchester title slide, the film
 * loops, sections lift into place as they're scrolled to, photos push in
 * under the pointer. All of it is CSS on the website (`constants/motion.ts`),
 * still in the app, and off under "reduce motion".
 */
export function EditorialHeader({
  width,
  wide,
  departments,
  onDepartment,
  onSearch,
  categories,
  onCategory,
  shops,
  pieces,
  cover,
  features,
  manchesterBrands,
  manchesterStories,
  journal,
  showcase,
  rails,
  savedIds,
  onOpenPiece,
  onSavePiece,
  onShop,
}: {
  width: number;
  wide: boolean;
  departments: { label: string; image?: string }[];
  onDepartment: (label: string) => void;
  /** Run a search (the home page's own field and its trending chips). */
  onSearch: (query: string) => void;
  /** The catalogue's biggest sections, for the "shop by category" rail. */
  categories: RailCategory[];
  onCategory: (key: string) => void;
  /** How many shops and pieces the loaded catalogue really holds (0 until it's in). */
  shops: number;
  pieces: number;
  cover?: Story;
  features: Story[];
  manchesterBrands: Panel[];
  manchesterStories: Story[];
  journal: Story[];
  /** Hand-picked pieces, placed in order through the page (six fill every slot). */
  showcase: ShowcasePiece[];
  /** Two short rows of listings (already resolved against the shops' live answers). */
  rails: { fresh: Product[]; more: Product[] };
  savedIds: ReadonlySet<string>;
  onOpenPiece: (item: Product) => void;
  onSavePiece: (item: Product) => void;
  onShop: () => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const pad = wide ? 40 : 16;
  const inner = width - pad * 2;
  const cols = (n: number, gap: number) => (wide ? (inner - gap * (n - 1)) / n : inner);
  // One piece at a time, alternating sides, spread through the stories.
  const show = (i: number, kicker?: string) => {
    // A "made in Manchester" label only ever sits on a piece from a Manchester shop.
    const fromManchester = SHOPIFY_STORES.some((st) => st.brand === showcase[i]?.brand && st.city === 'Manchester');
    const label = kicker?.includes('MANCHESTER') && !fromManchester ? 'ON DISPLAY' : kicker;
    return <Showcase piece={showcase[i]} width={width} wide={wide} pad={pad} flipped={i % 2 === 1} kicker={label} index={i} total={showcase.length} />;
  };
  // The journal in thirds, with a piece on display between each.
  const third = Math.ceil(journal.length / 3);
  const journalPart = (from: number, title?: string) => {
    const part = journal.slice(from, from + third);
    if (!part.length) return null;
    return (
      <View style={[s.section, { paddingHorizontal: pad }]}>
        {title && (
          <Reveal style={s.sectionHead}>
            <Display size={wide ? 46 : 30} color={c.text}>
              {title}
            </Display>
            <View style={s.sectionRule} />
          </Reveal>
        )}
        <View style={{ flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', gap: wide ? 24 : 18 }}>
          {part.map((st, i) => (
            <Reveal key={st.id} delay={stagger(i % 3, 80)} style={{ width: cols(3, 24) }}>
              <Pressable style={s.journalCard} onPress={() => readStory(st)} accessibilityRole="link" accessibilityLabel={st.title}>
                {({ hovered }) => (
                  <>
                    <HoverZoom active={hovered} scale={1.08} style={s.journalImg}>
                      <Image source={{ uri: st.image }} style={s.fill} contentFit="cover" />
                    </HoverZoom>
                    <View style={{ flex: 1 }}>
                      <Text style={s.meta}>{st.brand}</Text>
                      <Text style={[s.journalHeadline, transition('color', Dur.base), hovered && s.red]} numberOfLines={3}>
                        {st.title}
                      </Text>
                    </View>
                  </>
                )}
              </Pressable>
            </Reveal>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={{ width, backgroundColor: c.bg }}>
      {wide && (
      <Ticker
        items={[
          'independent UK shops',
          'Manchester first',
          shops > 0 ? `${shops} indie shops, one search` : 'indie shops, one search',
          'live prices from each shop',
          'buy a whole outfit, shop by shop',
        ]}
      />
      )}

      {/* What Shroo is, in one sentence, before anything else. */}
      <View style={[s.pitchBar, { paddingHorizontal: pad }]}>
        <Text style={[s.pitchText, wide && s.pitchTextWide]}>
          {PITCH}
        </Text>
      </View>
      <HeroPanels width={width} wide={wide} departments={departments} onDepartment={onDepartment} />
      <SearchBand wide={wide} pad={pad} shops={shops} onSearch={onSearch} />
      {/* The first listings, straight under search: real pieces, one tap from their product pages. */}
      <View style={{ paddingBottom: wide ? 72 : 44 }}>
        <PieceRail
          kicker="fresh from the shops"
          title="just in"
          items={rails.fresh}
          wide={wide}
          pad={pad}
          savedIds={savedIds}
          onOpen={onOpenPiece}
          onToggleSave={onSavePiece}
          seeAll={{ label: 'shop everything', onPress: onShop }}
        />
      </View>
      {wide && <StatsStrip wide={wide} pad={pad} shops={shops} pieces={pieces} />}
      <CategoryRail wide={wide} pad={pad} categories={categories} onCategory={onCategory} onAll={onShop} />

      {/* Everything below is the magazine — stories from the shops and the
          city — opening on a short fashion film playing on repeat. */}
      {wide ? (
      <View style={[s.culture, { height: 560, paddingHorizontal: pad, paddingBottom: 48, marginTop: 72 }]}>
        <LoopVideo />
        {/* A smooth darkening towards the bottom, so the title always reads. */}
        <Shade opacity={0.66} from={0.3} rgb="10,6,14" />
        <Reveal>
          <Kicker color={Brand.offWhite}>stories · style · manchester</Kicker>
          <Display size={wide ? 104 : 44} color="#FFFFFF" style={s.cultureTitle}>
            explore our culture
          </Display>
        </Reveal>
      </View>
      ) : (
        // On a phone the magazine just starts, with a plain heading — no film.
        <View style={[s.phoneHead, { paddingHorizontal: pad }]}>
          <Kicker>from the shops</Kicker>
          <Display size={30} color={c.text}>
            stories
          </Display>
        </View>
      )}

      {/* Cover story */}
      {cover && (
        <Pressable onPress={() => readStory(cover)} accessibilityRole="link" accessibilityLabel={cover.title}>
          {({ hovered }) => (
            <>
              <HoverZoom active={hovered} scale={1.04} ms={1600} style={{ width, height: wide ? 600 : 380 }}>
                <Image source={{ uri: cover.image }} style={s.fill} contentFit="cover" />
              </HoverZoom>
              <Shade opacity={0.72} from={0.25} rgb="0,0,0" />
              <View style={[s.coverText, { left: pad, right: pad, bottom: wide ? 40 : 26 }]}>
                <Text style={s.kicker}>
                  {cover.manchester ? 'MANCHESTER · ' : 'COVER STORY · '}
                  {cover.brand.toUpperCase()}
                </Text>
                <Text style={[s.coverHeadline, { fontSize: wide ? 72 : 36, lineHeight: wide ? 72 : 37 }, wide && { maxWidth: 1100 }]}>{cover.title.toUpperCase()}</Text>
                {cover.excerpt ? (
                  <Text style={[s.coverDek, wide && { maxWidth: 640 }]} numberOfLines={3}>
                    {cover.excerpt}
                  </Text>
                ) : null}
                <ArrowLabel active={hovered} textStyle={s.readOn} style={s.readOnRow}>
                  READ THE STORY
                </ArrowLabel>
              </View>
            </>
          )}
        </Pressable>
      )}

      {show(0, 'THE EDIT · ON DISPLAY')}

      {/* Features 02–04 */}
      <View style={[s.section, { paddingHorizontal: pad, flexDirection: wide ? 'row' : 'column', gap: wide ? 28 : 30 }]}>
        {features.map((st, i) => (
          <Reveal key={st.id} delay={stagger(i, 110)} style={{ width: cols(3, 28) }}>
            <StoryCard story={st} num={`0${i + 2}`} aspect={wide ? 4 / 5 : 4 / 3} />
          </Reveal>
        ))}
      </View>

      {wide && show(1)}

      {/* Made in Manchester */}
      {(manchesterBrands.length > 0 || manchesterStories.length > 0) && (
        <View style={s.mcr}>
          <Text style={[s.mcrKicker, { paddingHorizontal: pad }]}>THE CITY</Text>
          {/* The section's title, as a slow ticker running the width of the wall. */}
          <View accessibilityRole="header" {...headingLevel(2)} accessibilityLabel="made in Manchester">
            <Marquee speed={wide ? 60 : 40} style={s.mcrMarquee}>
              <Display size={wide ? 148 : 66} color={Brand.offWhite} header={false}>
                made in manchester
              </Display>
              <View style={[s.mcrStar, wide && s.mcrStarWide]} />
            </Marquee>
          </View>
          <Text style={[s.mcrDek, { paddingHorizontal: pad }]}>Labels from the city, and what’s on in its galleries, studios and stages.</Text>

          {manchesterBrands.length > 0 && (
            <View style={[s.mcrBrands, { paddingHorizontal: pad }]}>
              {manchesterBrands.map((b, i) => {
                const w = wide ? (inner - 16 * (manchesterBrands.length - 1)) / manchesterBrands.length : (inner - 12) / 2;
                return (
                  <Reveal key={b.label} delay={stagger(i, 90)} style={{ width: w }}>
                    <Pressable onPress={b.onPress} accessibilityRole="button" accessibilityLabel={`shop ${b.label}`}>
                      {({ hovered }) => (
                        <>
                          <HoverZoom active={hovered} scale={1.06} style={s.mcrPhoto}>
                            {b.image ? <Image source={{ uri: b.image }} style={s.fill} contentFit="cover" /> : <View style={[s.fill, { backgroundColor: Brand.red }]} />}
                          </HoverZoom>
                          <Text style={s.mcrBrand}>{b.label}</Text>
                          <ArrowLabel active={hovered} textStyle={s.mcrShop} style={s.mcrShopRow} travel={5}>
                            shop the label
                          </ArrowLabel>
                        </>
                      )}
                    </Pressable>
                  </Reveal>
                );
              })}
            </View>
          )}

          {wide && manchesterStories.length > 0 && (
            <View style={[s.mcrStories, { paddingHorizontal: pad, flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', gap: wide ? 28 : 26 }]}>
              {manchesterStories.map((st, i) => (
                <Reveal key={st.id} delay={stagger(i % 3, 110)} style={{ width: cols(3, 28) }}>
                  <StoryCard story={st} aspect={3 / 2} onInk />
                </Reveal>
              ))}
            </View>
          )}
        </View>
      )}

      {wide && show(2, 'MADE IN MANCHESTER · ON DISPLAY')}

      {/* The journal — every other story, in thirds, a piece between each */}
      {/* More listings before the long read. */}
      {wide && (
      <View style={{ paddingTop: 88 }}>
        <PieceRail
          kicker="keep looking"
          title="more to love"
          items={rails.more}
          wide={wide}
          pad={pad}
          savedIds={savedIds}
          onOpen={onOpenPiece}
          onToggleSave={onSavePiece}
          seeAll={{ label: 'see every piece', onPress: onShop }}
        />
      </View>
      )}

      {journalPart(0, 'THE JOURNAL')}
      {/* A phone stops after the first part of the journal: the rest, and the
          pieces between, made the page feel endless at that width. */}
      {wide && (
        <>
          {show(3)}
          {journalPart(third)}
          {show(4)}
          {journalPart(third * 2)}
          {show(5)}
        </>
      )}

      <ClosingBand wide={wide} pad={pad} onDepartment={onDepartment} onShop={onShop} />
    </View>
  );
}

/** A story as a card: photo, (number,) headline, a line of it, who it's from. Fills its parent's width. */
function StoryCard({ story, num, aspect, onInk }: { story: Story; num?: string; aspect: number; onInk?: boolean }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={() => readStory(story)} accessibilityRole="link" accessibilityLabel={story.title}>
      {({ hovered }) => (
        <>
          <HoverZoom active={hovered} style={{ width: '100%', aspectRatio: aspect }}>
            <Image source={{ uri: story.image }} style={s.fill} contentFit="cover" />
          </HoverZoom>
          {num && <Text style={s.num}>{num}</Text>}
          <Text style={[s.headline, onInk && s.onInk, !num && { marginTop: 12 }, transition('color', Dur.base), hovered && !onInk && s.red]}>{story.title}</Text>
          {story.excerpt ? (
            <Text style={[s.excerpt, onInk && { color: Brand.offWhiteDim }]} numberOfLines={2}>
              {story.excerpt}
            </Text>
          ) : null}
          <ArrowLabel active={hovered} textStyle={[s.meta, s.metaLink, onInk && s.onInk]} style={s.metaRow} travel={5}>
            {`${story.brand} · read`}
          </ArrowLabel>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    fill: { width: '100%', height: '100%' },
    red: { color: Brand.red },
    onInk: { color: Brand.offWhite },

    phoneHead: { paddingTop: 64, paddingBottom: 20, gap: 6 },
    culture: { justifyContent: 'flex-end', backgroundColor: Brand.red, overflow: 'hidden' },
    cultureTitle: { marginTop: 6 },
    pitchBar: { paddingVertical: 14, backgroundColor: c.bg },
    pitchText: { fontFamily: Fonts.sansBold, fontSize: 15, lineHeight: 21, color: c.text, textAlign: 'center' },
    pitchTextWide: { fontSize: 18, lineHeight: 26 },
    coverText: { position: 'absolute' },
    kicker: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 3, color: '#fff', marginBottom: 10 },
    coverHeadline: { fontFamily: Fonts.display, color: '#fff', letterSpacing: -1 },
    coverDek: { fontFamily: Fonts.sansMedium, fontSize: 14, lineHeight: 20, color: '#fff', marginTop: 12 },
    readOnRow: { marginTop: 14 },
    readOn: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 2, color: '#fff' },

    section: { paddingTop: 56, paddingBottom: 8 },
    num: { fontFamily: Fonts.display, fontSize: 28, color: Brand.red, marginTop: 12 },
    headline: { fontFamily: Fonts.display, fontSize: 20, lineHeight: 23, color: c.text, marginTop: 2 },
    excerpt: { fontFamily: Fonts.sans, fontSize: 13.5, lineHeight: 19, color: c.textDim, marginTop: 6 },
    meta: { fontFamily: Fonts.sansBold, fontSize: 11, color: c.text, marginTop: 8, textTransform: 'uppercase', letterSpacing: 1.5 },
    metaRow: { marginTop: 8 },
    metaLink: { marginTop: 0 },

    mcr: { backgroundColor: Brand.red, paddingTop: 52, paddingBottom: 56, marginTop: 64, overflow: 'hidden' },
    mcrKicker: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 3, color: Brand.offWhiteDim },
    mcrMarquee: { marginTop: 4 },
    mcrStar: { width: 14, height: 14, borderRadius: 7, backgroundColor: Brand.offWhite, marginHorizontal: 22 },
    mcrStarWide: { width: 26, height: 26, borderRadius: 13, marginHorizontal: 44 },
    mcrDek: { fontFamily: Fonts.sansMedium, fontSize: 15, color: Brand.offWhiteDim, marginTop: 6 },
    mcrBrands: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 32 },
    mcrPhoto: { width: '100%', aspectRatio: 3 / 4 },
    mcrBrand: { fontFamily: Fonts.display, fontSize: 18, color: Brand.offWhite, marginTop: 10 },
    mcrShopRow: { marginTop: 3 },
    mcrShop: { fontFamily: Fonts.sansBold, fontSize: 11, letterSpacing: 1.5, color: Brand.offWhiteDim, textTransform: 'uppercase' },
    mcrStories: { marginTop: 40 },

    sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 22 },
    sectionRule: { flex: 1, height: 2, backgroundColor: Brand.red },
    journalCard: { flexDirection: 'row', gap: 14, paddingBottom: 16, borderBottomWidth: 1, borderColor: c.lineStrong },
    journalImg: { width: 104, height: 104 },
    journalHeadline: { fontFamily: Fonts.display, fontSize: 16, lineHeight: 19, color: c.text, marginTop: 4 },
  });
