import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { ArrowIcon, BagIcon, CloseIcon, PlusIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { kindOf, PIECE_KINDS } from '@/constants/pieceKinds';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { describeTotal, formatTotal, SUGGESTED_CATEGORIES, UNSORTED, useWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/** The page never grows wider than this; past it, the margins do. */
const PAGE_MAX = 1240;
export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** LinkedIn, Instagram and Facebook open links in their own browser, which keeps its own storage. */
function useInAppBrowser(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') setInApp(/LinkedInApp|FBAN|FBAV|Instagram/i.test(navigator.userAgent));
  }, []);
  return inApp;
}

export default function WardrobeScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const inAppBrowser = useInAppBrowser();
  const { width } = useWindowDimensions();
  const wide = useIsWideWeb();
  const { items, categories, itemsIn, categoryTotal, categoryExists, total, addCategory } = useWardrobe();
  const empty = items.length === 0;

  const pad = wide ? 48 : 20;
  const inner = Math.min(width, PAGE_MAX) - pad * 2;
  // One wardrobe card across on a phone, up to three on a wide window.
  const cols = wide ? (inner >= 1000 ? 3 : 2) : 1;
  const gap = wide ? 20 : 12;
  const cardWidth = Math.floor((inner - gap * (cols - 1)) / cols);

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const commit = (value?: string) => {
    addCategory(value ?? name);
    setName('');
    setAdding(false);
  };
  const unusedSuggestions = SUGGESTED_CATEGORIES.filter((x) => !categoryExists(x));

  const openWardrobe = (cat: string) => router.push({ pathname: '/wardrobe/[category]', params: { category: cat } });

  return (
    <View style={s.root}>
      <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
        <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 56 : 28 }]}>
          {/* The page's name, what's in it, and the two things you can do from here. */}
          <View style={[s.head, wide && s.headWide]}>
            <View style={[s.headWords, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)]}>
              <Display size={TextSize.large} color={Brand.red} style={s.title}>
                wardrobe
              </Display>
              <Text style={s.sub}>
                {empty ? 'save pieces from any shop, sort them into wardrobes, then fill each shop’s basket in one go.' : `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${describeTotal(total)}`}
              </Text>
              {inAppBrowser && <Text style={s.sub}>you’re in an app’s own browser. open shroo in Safari or Chrome to keep your wardrobe.</Text>}
            </View>
            <View style={[s.headActions, !wide && s.headActionsNarrow, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 140)]}>
              <Button
                label={adding ? 'cancel' : 'new wardrobe'}
                onPress={() => setAdding((a) => !a)}
                variant="outline"
                full={!wide}
                icon={(color) => (adding ? <CloseIcon size={17} color={color} weight={2.2} /> : <PlusIcon size={17} color={color} weight={2.2} />)}
                accessibilityLabel={adding ? 'cancel new wardrobe' : 'new wardrobe'}
              />
              {items.length > 0 && (
                <Button
                  label={`shopping list · ${formatTotal(total)}`}
                  onPress={() => router.push('/checkout')}
                  full={!wide}
                  icon={(color) => <BagIcon size={18} color={color} weight={2} />}
                  accessibilityLabel={`shopping list, ${describeTotal(total)} total`}
                />
              )}
            </View>
          </View>

          {adding && (
            <View style={[s.addBlock, enter({ opacity: 0, transform: 'translate3d(0, -8px, 0)' }, Dur.base)]}>
              <View style={s.addRow}>
                <TextInput
                  style={s.addInput}
                  value={name}
                  onChangeText={setName}
                  placeholder="name a wardrobe, like winter clothes"
                  placeholderTextColor={c.textFaint}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => commit()}
                  accessibilityLabel="new wardrobe name"
                />
                <Button label="add" onPress={() => commit()} disabled={!name.trim()} accessibilityLabel="add wardrobe" />
              </View>
              {unusedSuggestions.length > 0 && (
                <View style={s.suggestions}>
                  {unusedSuggestions.map((x) => (
                    <Pressable
                      key={x}
                      onPress={() => commit(x)}
                      accessibilityRole="button"
                      accessibilityLabel={`add wardrobe ${x}`}
                      style={({ hovered }) => [s.suggestion, transition('background-color, border-color', Dur.fast), hovered && s.suggestionHover]}>
                      <PlusIcon size={13} color={Brand.red} weight={2.4} />
                      <Text style={s.suggestionText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                        {x.toLowerCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Nothing saved yet: say how it works, and send them shopping. */}
          {empty && (
            <View style={s.section}>
              <View style={s.sectionHead}>
                <Kicker>nothing saved yet</Kicker>
                <Display size={TextSize.medium} color={c.text} style={s.sectionTitle}>
                  start a wardrobe
                </Display>
                <Text style={s.lede}>
                  make a wardrobe for anything, like this winter, a wedding or a trip, and name it whatever you like. then tap the little wardrobe icon on
                  any piece from any shop to add it. when you’re ready, buy the lot, one shop at a time.
                </Text>
              </View>
              <View style={s.emptyActions}>
                <WardrobeIcon size={30} color={Brand.red} />
                <Button label="start shopping" onPress={() => router.push('/shop/all')} arrow role="link" />
              </View>
            </View>
          )}

          {/* Every wardrobe, as a card you can open. */}
          {categories.some((cat) => cat !== UNSORTED || itemsIn(cat).length > 0) && (
            <View style={s.section}>
              <View style={s.sectionHead}>
                <Kicker>{`${categories.length} ${categories.length === 1 ? 'wardrobe' : 'wardrobes'}`}</Kicker>
                <Display size={TextSize.medium} color={c.text} style={s.sectionTitle}>
                  your wardrobes
                </Display>
              </View>
              <View style={[s.list, { gap }]}>
                {categories.map((cat, i) => {
                  const catItems = itemsIn(cat);
                  if (catItems.length === 0 && cat === UNSORTED) return null;
                  return (
                    <WardrobeCard
                      key={cat}
                      name={cat}
                      items={catItems}
                      total={formatTotal(categoryTotal(cat))}
                      spoken={describeTotal(categoryTotal(cat))}
                      width={cardWidth}
                      order={i}
                      onOpen={() => openWardrobe(cat)}
                      onList={() => router.push({ pathname: '/checkout', params: { category: cat } })}
                    />
                  );
                })}
              </View>
            </View>
          )}
        </View>
        <SiteFooter />
      </ScrollView>
      <WardrobeUndoBar raised />
    </View>
  );
}

/** Small photos shown per section on a wardrobe card before it rolls up into "+n". */
const THUMBS = 4;

function WardrobeCard({
  name,
  items,
  total,
  spoken,
  width,
  order,
  onOpen,
  onList,
}: {
  name: string;
  items: WardrobeItem[];
  total: string;
  spoken: string;
  width: number;
  order: number;
  onOpen: () => void;
  onList: () => void;
}) {
  const s = useThemedStyles(makeStyles);
  const things = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  // What's in it at a glance: each section that has something, with a few small photos.
  const sections = PIECE_KINDS.map((k) => ({ ...k, pieces: items.filter((it) => kindOf(it.title) === k.key) })).filter((k) => k.pieces.length > 0);
  const summary = sections.map((k) => `${k.pieces.length} ${k.label}`).join(', ');

  if (items.length === 0) {
    return (
      <Pressable
        onPress={onOpen}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${name}, empty wardrobe`}
        accessibilityHint="opens the wardrobe"
        style={({ hovered }) => [s.card, s.cardEmpty, { width }, transition('border-color', Dur.base), hovered && s.cardEmptyHover]}>
        <View style={s.cardWords}>
          <Display size={TextSize.medium} color={Brand.red} lines={1} header={false}>
            {name}
          </Display>
          <Text style={s.cardMeta}>empty, move things in from here</Text>
        </View>
        <ArrowIcon size={20} color={Brand.red} weight={2} />
      </Pressable>
    );
  }

  return (
    // The card opens the wardrobe; its shopping-list button sits under it
    // as a sibling — on the web a button can't hold another button.
    <View style={[s.card, { width }, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.slow, stagger(order, 80))]}>
      <Pressable onPress={onOpen} accessible accessibilityRole="button" accessibilityLabel={`${name}, ${things}: ${summary}. ${spoken}`} accessibilityHint="opens the wardrobe">
        {({ hovered }) => (
          <>
            <View style={s.cardBody}>
              <View style={s.cardWords}>
                <Display size={TextSize.medium} color={Brand.red} lines={1} header={false}>
                  {name}
                </Display>
                <Text style={s.cardMeta}>{things}</Text>
              </View>
              <View style={[s.go, transition('background-color, transform', Dur.base, Ease.out), hovered && s.goHover]}>
                <ArrowIcon size={18} color={hovered ? Brand.offWhite : Brand.red} weight={2.2} />
              </View>
            </View>
            <View style={s.sections} importantForAccessibility="no-hide-descendants">
              {sections.map((k) => (
                <View key={k.key} style={s.section2}>
                  <View style={s.sectionWords}>
                    <Text style={s.sectionLabel} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      {k.label}
                    </Text>
                    <Text style={s.sectionCount} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      {k.pieces.length}
                    </Text>
                  </View>
                  <View style={s.thumbs}>
                    {k.pieces.slice(0, THUMBS).map((it) => (
                      <ProductImage key={it.id} listing={it} style={s.thumb} iconSize={12} radius={5} />
                    ))}
                    {k.pieces.length > THUMBS && (
                      <View style={[s.thumb, s.thumbMore]}>
                        <Text style={s.thumbMoreText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          +{k.pieces.length - THUMBS}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </Pressable>
      <Pressable
        onPress={onList}
        accessibilityRole="button"
        accessibilityLabel={`buy the whole of ${name}, ${spoken}`}
        style={({ hovered }) => [s.listRow, transition('background-color', Dur.fast), hovered && s.listRowHover]}>
        <BagIcon size={17} color={Brand.red} weight={2} />
        <Text style={s.listText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          buy this wardrobe
        </Text>
        <Text style={s.listTotal} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {total}
        </Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    screen: { flex: 1, backgroundColor: c.bg },
    page: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingBottom: 72 },

    head: { gap: 20 },
    headWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    headWords: { flexShrink: 1 },
    title: { marginTop: 8 },
    sub: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text, marginTop: 12 },
    headActions: { flexDirection: 'row', gap: 10 },
    headActionsNarrow: { flexDirection: 'column' },

    addBlock: { marginTop: 22, padding: 16, gap: 12, backgroundColor: c.card, borderRadius: 16 },
    addRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
    addInput: {
      flex: 1,
      height: 48,
      borderRadius: 999,
      paddingHorizontal: 20,
      backgroundColor: c.bg,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.text,
    },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    suggestionHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    suggestionText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },

    section: { marginTop: 56 },
    sectionHead: { marginBottom: 24 },
    sectionTitle: { marginTop: 6 },
    lede: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textDim, lineHeight: 21, maxWidth: 640, marginTop: 12 },
    emptyActions: { alignItems: 'flex-start', gap: 16 },


    list: { flexDirection: 'row', flexWrap: 'wrap' },
    card: { backgroundColor: c.card, borderRadius: 18, overflow: 'hidden', justifyContent: 'space-between' },
    cardEmpty: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: 22, backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    cardEmptyHover: { borderColor: Brand.red },
    sections: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
    section2: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    sectionWords: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8, minWidth: 0 },
    sectionLabel: { flexShrink: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, color: c.text, textTransform: 'uppercase' },
    sectionCount: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    thumbs: { flexDirection: 'row', gap: 4 },
    thumb: { width: 34, height: 42, borderRadius: 5, backgroundColor: c.bgSunk },
    thumbMore: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    thumbMoreText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },
    cardBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
    cardWords: { flex: 1, gap: 3 },
    cardMeta: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    go: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    goHover: { backgroundColor: Brand.red, transform: [{ translateX: 3 }] },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: c.line, ...web({ cursor: 'pointer' }) },
    listRowHover: { backgroundColor: c.accentSoft },
    listText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.red, textTransform: 'uppercase' },
    listTotal: { fontFamily: Fonts.display, fontSize: TextSize.small, color: c.text },
  });
