import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Col, GUTTER, LINE, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { PHOTO_ASPECT, ROW_GAP, SearchTile } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { ShrooLogo } from '@/components/ShrooLogo';
import { Display } from '@/components/ui/Display';
import type { Product } from '@/constants/catalog';
import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';
import { shopifySized } from '@/constants/imageProxy';
import { web } from '@/constants/motion';
import { TAGLINE } from '@/constants/positioning';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { tidyName, tidyPrice } from '@/constants/tidy';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/** The empty red above the logo. */
const FIELD = { wide: 256, phone: 170 };
/** The wordmark's width over its height. */
const LOGO_ASPECT = 1165 / 321;

/** How far down the page the red field ends (the header turns white there). */
export const heroHeight = (width: number, wide: boolean) => (wide ? FIELD.wide : FIELD.phone) + (width - GUTTER * 2) / LOGO_ASPECT + GUTTER;

/** How many pieces "just in" shows: one large, four small. */
export const JUST_IN = 5;

const SHOPS = SHOPIFY_STORES.map((st) => ({ id: st.retailerId, name: st.brand })).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

/** The big photo under the logo. */
export type Cover = { id: string; image: string; alt: string; title: string; brand: string; price?: string | null };

/**
 * The home page (Sam's pick of the mock-ups, Dec 2026): a red field with the
 * logo as wide as the page, one photo edge to edge, search, five pieces that
 * have just come in, and the name of every shop. Nothing moves and nothing
 * explains itself. The space around things is part of the design, so think
 * twice before filling it.
 *
 * It's on screen before the catalogue is: only the row of new pieces waits.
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
  const tile = (i: number, large = false) =>
    fresh[i] ? (
      <SearchTile item={fresh[i]} large={large} saved={savedIds.has(fresh[i].id)} onPress={() => onOpen(fresh[i].id)} onToggleSave={() => onSave(fresh[i])} />
    ) : (
      <View style={s.blank} />
    );

  return (
    <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
      <View style={s.field}>
        <View style={wide ? s.empty : s.emptyPhone}>
          {!wide && (
            <Row ink={Brand.offWhite} style={s.tagline}>
              <Col rule>
                <Words bold>{TAGLINE}</Words>
              </Col>
            </Row>
          )}
        </View>
        <ShrooLogo fill color={Brand.offWhite} />
      </View>

      <Pressable onPress={() => onOpen(cover.id)} accessibilityRole="link" accessibilityLabel={`${cover.title}, ${cover.brand}${cover.price ? `, ${cover.price}` : ''}`}>
        <Image source={{ uri: shopifySized(cover.image, wide ? 2400 : 1100) }} style={[s.cover, wide && s.coverWide]} contentFit="cover" contentPosition={{ left: '50%', top: '14%' }} priority="high" accessibilityLabel={cover.alt} alt={cover.alt} />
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
            <Col span={3} rule>
              <Question />
            </Col>
            <Col span={3} rule>
              <SearchLine onSearch={onSearch} />
            </Col>
          </Row>
        ) : (
          <>
            <Row>
              <Col rule>
                <Question />
              </Col>
            </Row>
            <Row>
              <Col rule>
                <SearchLine onSearch={onSearch} />
              </Col>
            </Row>
          </>
        )}
      </View>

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
            {wide ? (
              // One piece at half the page and four small ones, a column of white between them:
              // the first pair hangs from the rule, the second stands on the big one's foot.
              <Row>
                <Col span={3} rule>
                  {tile(0, true)}
                </Col>
                <Col rule style={s.apart}>
                  <View>
                    <Words bold header={2}>
                      just in
                    </Words>
                    {everything}
                  </View>
                </Col>
                <Col span={2} rule style={[s.apart, s.pieces]}>
                  {[1, 3].map((i) => (
                    <Row key={i} flush>
                      <Col>{tile(i)}</Col>
                      <Col>{tile(i + 1)}</Col>
                    </Row>
                  ))}
                </Col>
              </Row>
            ) : (
              <View style={s.pieces}>
                <Row style={s.phoneHead}>
                  <Col rule>
                    <Display size={TextSize.large} color={Brand.ink}>
                      just in
                    </Display>
                  </Col>
                </Row>
                <Row>
                  <Col rule>{tile(0)}</Col>
                </Row>
                {[1, 3].map((i) => (
                  <Row key={i}>
                    <Col rule>{tile(i)}</Col>
                    <Col rule>{tile(i + 1)}</Col>
                  </Row>
                ))}
                <Row>
                  <Col>{everything}</Col>
                </Row>
              </View>
            )}
          </View>
        )}
      </View>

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

function Question() {
  return (
    <Display size={TextSize.large} color={Brand.ink} header={1} leading={60 / 56} fit={false}>
      what are you looking for?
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

/** One field over every shop at once: the same search as the header's. */
function SearchLine({ onSearch }: { onSearch: (query: string) => void }) {
  const { c } = useTheme();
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
          placeholderTextColor={c.textDim}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={[s.input, web({ outlineStyle: 'none' })]}
          accessibilityLabel="search every shop"
        />
        <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="search" style={s.go}>
          <Words bold red>
            search
          </Words>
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
    field: { backgroundColor: Brand.red, paddingHorizontal: GUTTER, paddingBottom: GUTTER },
    empty: { height: FIELD.wide },
    emptyPhone: { height: FIELD.phone },
    tagline: { paddingHorizontal: 0 },
    cover: { width: '100%', aspectRatio: 390 / 560, backgroundColor: c.bgSunk },
    coverWide: { aspectRatio: 1440 / 900 },
    caption: { paddingTop: 10 },

    apart: { justifyContent: 'space-between' },
    stack: { gap: ROW_GAP },
    pieces: { gap: ROW_GAP },
    phoneHead: { marginBottom: -GUTTER },
    blank: { width: '100%', aspectRatio: PHOTO_ASPECT, backgroundColor: c.bgSunk, marginBottom: 10 + LINE * 3 },

    line: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.text },
    input: { flex: 1, minWidth: 0, height: 58, padding: 0, fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.text },
    go: { height: 58, justifyContent: 'center', paddingLeft: GUTTER },
  });
