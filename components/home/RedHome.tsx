import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Col, GUTTER, LINE, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { PHOTO_ASPECT, ROW_GAP, SearchTile } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { Display } from '@/components/ui/Display';
import type { Product } from '@/constants/catalog';
import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';
import { shopifySized } from '@/constants/imageProxy';
import { Dur, enter, transition, web } from '@/constants/motion';
import { TAGLINE } from '@/constants/positioning';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { tidyName, tidyPrice } from '@/constants/tidy';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** Roughly how far down the page the red band ends (the header turns white there). */
export const heroHeight = (wide: boolean) => (wide ? 220 : 340);

/** How many pieces "just in" shows: two rows across a wide page, the first six on a phone. */
export const JUST_IN = 12;
const JUST_IN_PHONE = 6;

const SHOPS = SHOPIFY_STORES.map((st) => ({ id: st.retailerId, name: st.brand })).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

/**
 * The two ways in, straight under the search. Their photos are written out
 * here so they're on screen with the page; they stand for the whole
 * department, so they link there and not to the piece in them.
 */
const DEPARTMENTS = [
  {
    name: 'women',
    href: '/shop/women',
    image: 'https://cdn.shopify.com/s/files/1/0225/3151/files/DR2268PNK_1.jpg?v=1742897052',
    alt: 'pink dress from Sister Jane',
    position: { left: '50%', top: '18%' },
  },
  {
    name: 'men',
    href: '/shop/men',
    image: 'https://cdn.shopify.com/s/files/1/2530/3930/files/Mens_Uig-Cable-Knit-Jumper_Brown_Autumn-WInter-Editorial-1026_Community-Clothing.jpg?v=1795187428',
    alt: 'brown cable knit jumper and jacket from Community Clothing',
    position: { left: '50%', top: '8%' },
  },
] as const;

/** The big photo, further down. */
export type Cover = { id: string; image: string; alt: string; title: string; brand: string; price?: string | null };

/**
 * The home page. The first screen has a stranger's three answers on it before
 * any scrolling (Sam, Dec 2026: a giant logo alone pushes people away): what
 * Shroo is, a field to search it, and the way into women and men. After that,
 * new pieces with their prices, one photo edge to edge and the name of every shop.
 *
 * It's on screen before the catalogue is: only the pieces wait.
 */
export function RedHome({
  wide,
  cover,
  fresh,
  state,
  onRetry,
  savedIds,
  onOpen,
  onSave,
  onSearch,
}: {
  wide: boolean;
  cover: Cover;
  /** Up to `JUST_IN` new pieces, already resolved against the shops' live answers. */
  fresh: Product[];
  state: 'loading' | 'ready' | 'failed';
  onRetry: () => void;
  savedIds: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onSave: (item: Product) => void;
  onSearch: (query: string) => void;
}) {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const gap = { marginTop: sectionGap(wide) };
  const everything = <WordLink onPress={() => router.push('/shop/all')}>shop everything</WordLink>;
  const across = wide ? 6 : 2;
  const tile = (i: number) =>
    fresh[i] ? (
      <SearchTile item={fresh[i]} saved={savedIds.has(fresh[i].id)} onPress={() => onOpen(fresh[i].id)} onToggleSave={() => onSave(fresh[i])} />
    ) : (
      <View style={s.blank} />
    );

  return (
    <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
      <View style={[s.field, wide && s.fieldWide]}>
        {wide ? (
          <Row ink={Brand.offWhite}>
            <Col span={3}>
              <Headline words={TAGLINE.replace(' in one place', '\nin one place')} />
            </Col>
            <Col span={3} rule>
              <SearchLine onSearch={onSearch} />
            </Col>
          </Row>
        ) : (
          <>
            <Row ink={Brand.offWhite}>
              <Col>
                <Headline words={TAGLINE} />
              </Col>
            </Row>
            <Row ink={Brand.offWhite}>
              <Col rule>
                <SearchLine onSearch={onSearch} />
              </Col>
            </Row>
          </>
        )}
      </View>

      <Row style={wide ? s.firstWide : s.first}>
        {DEPARTMENTS.map((d) => (
          <Col key={d.name} span={across / 2} rule>
            <Pressable onPress={() => router.push(d.href)} accessibilityRole="link" accessibilityLabel={`shop ${d.name}`} style={web({ cursor: 'pointer' })}>
              {({ hovered, pressed }) => {
                const active = !!hovered || pressed;
                return (
                  <>
                    <Display size={TextSize.large} color={active ? Brand.red : Brand.ink} header={2} leading={60 / 56}>
                      {d.name}
                    </Display>
                    <View style={s.photo}>
                      <HoverZoom active={active} style={[s.door, wide && s.doorWide]}>
                        {/* Settles into its frame as the page opens: a hint of movement where nothing hovers. */}
                        <View style={[s.fill, enter({ transform: 'scale(1.06)' }, 1600)]}>
                          <Image source={{ uri: shopifySized(d.image, wide ? 1400 : 700) }} style={s.fill} contentFit="cover" contentPosition={d.position} priority="high" accessibilityLabel={d.alt} alt={d.alt} />
                        </View>
                      </HoverZoom>
                      {/* The way in, as on a station sign. It's always there, so it works by touch too. */}
                      <View style={[s.arrow, transition('width', Dur.slow), active && s.arrowActive]} pointerEvents="none">
                        <ArrowIcon size={22} color={Brand.offWhite} weight={2.4} />
                      </View>
                    </View>
                  </>
                );
              }}
            </Pressable>
          </Col>
        ))}
      </Row>

      <View style={gap}>
        {state === 'failed' ? (
          <Row>
            <Col rule>
              <Words bold>can’t load the feed</Words>
              <Words>the pieces didn’t arrive. check your connection.</Words>
              <WordLink role="button" bold onPress={onRetry} tall>
                try again
              </WordLink>
            </Col>
          </Row>
        ) : (
          <View accessibilityLabel={state === 'loading' ? 'loading the catalogue' : undefined} accessibilityRole={state === 'loading' ? 'progressbar' : undefined}>
            <View style={s.pieces}>
              <Row style={s.head}>
                <Col span={across - 1} rule>
                  <Words bold header={2}>
                    just in
                  </Words>
                </Col>
                <Col rule>{everything}</Col>
              </Row>
              {Array.from({ length: (wide ? JUST_IN : JUST_IN_PHONE) / across }, (_, r) => (
                <Row key={r}>
                  {Array.from({ length: across }, (_unused, i) => (
                    <Col key={i}>{tile(r * across + i)}</Col>
                  ))}
                </Row>
              ))}
            </View>
          </View>
        )}
      </View>

      <Pressable style={gap} onPress={() => onOpen(cover.id)} accessibilityRole="link" accessibilityLabel={`${cover.title}, ${cover.brand}${cover.price ? `, ${cover.price}` : ''}`}>
        <Image source={{ uri: shopifySized(cover.image, wide ? 2400 : 1100) }} style={[s.cover, wide && s.coverWide]} contentFit="cover" contentPosition={{ left: '50%', top: '14%' }} accessibilityLabel={cover.alt} alt={cover.alt} />
        {/* On a wide page the words stand in the last column, under nothing else: the photo keeps the rest. */}
        <Row style={s.caption}>
          {wide && <Col span={5} />}
          <Col>
            <Words bold>{tidyName(cover.title)}</Words>
            <Words>{cover.price ? `${cover.brand}, ${tidyPrice(cover.price)}` : cover.brand}</Words>
          </Col>
        </Row>
      </Pressable>

      <View style={[gap, !wide && s.stack]}>
        {wide ? (
          <Row>
            <Col span={2} rule>
              <ShopCount />
            </Col>
            <Col span={4} rule>
              <ShopNames columns={4} />
            </Col>
          </Row>
        ) : (
          <>
            <Row>
              <Col rule>
                <ShopCount />
              </Col>
            </Row>
            <Row>
              <Col rule>
                <ShopNames columns={2} />
              </Col>
            </Row>
          </>
        )}
      </View>

      <SiteFooter />
    </ScrollView>
  );
}

function Headline({ words }: { words: string }) {
  return (
    <Display size={TextSize.large} color={Brand.offWhite} header={1} leading={60 / 56} fit={false}>
      {words}
    </Display>
  );
}

function ShopCount() {
  return (
    <Display size={TextSize.large} color={Brand.ink} leading={60 / 56}>
      {`${SHOPS.length}\nshops`}
    </Display>
  );
}

/** One field over every shop at once: the same search as the header's. White, on the red. */
function SearchLine({ onSearch }: { onSearch: (query: string) => void }) {
  const s = useThemedStyles(makeStyles);
  const [draft, setDraft] = useState('');
  const go = () => {
    const q = draft.trim();
    if (q) onSearch(q);
  };
  return (
    <>
      <Words>{`search ${SHOPS.length} independent shops`}</Words>
      <View style={s.line}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={go}
          placeholder="a linen shirt, black boots"
          placeholderTextColor="rgba(255,255,255,0.85)"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={[s.input, web({ outlineStyle: 'none' })]}
          accessibilityLabel="search every shop"
        />
        <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="search" style={s.go}>
          <Words bold>search</Words>
        </Pressable>
      </View>
    </>
  );
}

/** Every shop, A to Z down each column, each opening its own page. */
function ShopNames({ columns }: { columns: number }) {
  const router = useRouter();
  const per = Math.ceil(SHOPS.length / columns);
  return (
    <Row flush>
      {Array.from({ length: columns }, (_, i) => (
        <Col key={i}>
          {SHOPS.slice(i * per, (i + 1) * per).map((shop) => (
            <WordLink key={shop.id} onPress={() => router.push({ pathname: '/shops/[id]', params: { id: shop.id } })} style={columns === 2 && phone.name}>
              {shop.name}
            </WordLink>
          ))}
        </Col>
      ))}
    </Row>
  );
}

const phone = StyleSheet.create({ name: { paddingVertical: 4 } });

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    field: { backgroundColor: Brand.red, paddingTop: 30, paddingBottom: GUTTER, gap: 30 },
    // The empty red above the words is what sets them apart from the header.
    fieldWide: { paddingTop: 60, paddingBottom: 40 },
    first: { marginTop: GUTTER },
    firstWide: { marginTop: 40 },
    door: { width: '100%', aspectRatio: PHOTO_ASPECT, backgroundColor: c.bgSunk },
    fill: { width: '100%', height: '100%' },
    photo: { marginTop: 10 },
    // In the photo's top corner; it reaches back into the photo when pointed at.
    arrow: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, paddingRight: 11, alignItems: 'flex-end', justifyContent: 'center', backgroundColor: Brand.red },
    arrowActive: { width: 88 },
    doorWide: { aspectRatio: 690 / 600 },
    cover: { width: '100%', aspectRatio: 390 / 560, backgroundColor: c.bgSunk },
    coverWide: { aspectRatio: 1440 / 900 },
    caption: { paddingTop: 10 },

    stack: { gap: ROW_GAP },
    pieces: { gap: ROW_GAP },
    // Closer to its own pieces than they are to each other.
    head: { marginBottom: -30 },
    blank: { width: '100%', aspectRatio: PHOTO_ASPECT, backgroundColor: c.bgSunk, marginBottom: 10 + LINE * 3 },

    line: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: Brand.offWhite },
    input: { flex: 1, minWidth: 0, height: 58, padding: 0, fontFamily: Fonts.sans, fontSize: TextSize.small, color: Brand.offWhite },
    go: { height: 58, justifyContent: 'center', paddingLeft: GUTTER },
  });
