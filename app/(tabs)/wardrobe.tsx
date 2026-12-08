import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { DataStatusPill } from '@/components/DataStatusPill';
import { ArrowIcon, BagIcon, CloseIcon, PlusIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { OutfitModel, zoneOf } from '@/components/wardrobe/OutfitModel';
import type { Zone } from '@/components/wardrobe/Mannequin';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { browseProducts, type Product } from '@/constants/catalog';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { describeTotal, formatTotal, SUGGESTED_CATEGORIES, UNSORTED, useWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';

/** The page never grows wider than this; past it, the margins do. */
const PAGE_MAX = 1240;
/** How many pieces of each kind the example outfit offers. */
const EXAMPLES_PER_PART = 3;

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Pieces from the shops to dress the model with before anything's been
 * saved — a few of each kind, all from one department so the outfit hangs
 * together. `[]` until the catalogue has loaded.
 */
function examplePieces(): Product[] {
  const feed = browseProducts({ limit: 400 });
  const department = feed[0]?.gender;
  const taken: Record<Zone, number> = { layer: 0, top: 0, bottom: 0, shoes: 0, extras: 0 };
  return feed.filter((p) => {
    if (p.gender !== department) return false;
    const zone = zoneOf(p.title);
    if (taken[zone] >= EXAMPLES_PER_PART) return false;
    taken[zone] += 1;
    return true;
  });
}

export default function WardrobeScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const wide = useIsWideWeb();
  const { items, categories, itemsIn, categoryTotal, categoryExists, total, addCategory, savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();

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

  // The fitting room tries on one wardrobe at a time: the one picked, else the first with anything in it.
  const filled = categories.filter((cat) => itemsIn(cat).length > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const trying = picked && filled.includes(picked) ? picked : filled[0];
  const tryingItems = trying ? itemsIn(trying) : [];

  // Nothing saved yet: the model wears an example from the shops instead,
  // every price checked with its shop like anywhere else on the site.
  const empty = items.length === 0;
  const catalogReady = useCatalogLoadStatus() === 'ready';
  const examples = useMemo(() => (empty && catalogReady ? examplePieces() : []), [empty, catalogReady]);
  const { verify, resolve } = useLiveProducts();
  useEffect(() => {
    if (examples.length) verify(examples.map((p) => p.id));
  }, [examples, verify]);

  const open = (p: Product) => router.push({ pathname: '/listing/[id]', params: { id: p.id } });
  const openWardrobe = (cat: string) => router.push({ pathname: '/wardrobe/[category]', params: { category: cat } });

  return (
    <View style={s.root}>
      <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
        <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 56 : 28 }]}>
          {/* The page's name, what's in it, and the two things you can do from here. */}
          <View style={[s.head, wide && s.headWide]}>
            <View style={[s.headWords, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)]}>
              <Kicker>everything you’ve saved</Kicker>
              <Display size={wide ? 104 : 54} color={Brand.red} style={s.title}>
                wardrobe
              </Display>
              <Text style={s.sub}>
                {empty ? 'save pieces from any shop, sort them into wardrobes, try them on your model.' : `${items.length} ${items.length === 1 ? 'thing' : 'things'} · ${describeTotal(total)} saved`}
              </Text>
              {items.length > 0 && (
                <View style={s.basisRow}>
                  <DataStatusPill status="stale" inline />
                  <Text style={s.basisText}>totals use the price when you saved it — the shopping list re-checks each one</Text>
                </View>
              )}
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
                  placeholder="name a wardrobe — winter clothes, wedding outfit…"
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

          {/* The fitting room: one wardrobe, tried on the model. */}
          {empty ? (
            <View style={s.section}>
              <View style={s.sectionHead}>
                <Kicker>nothing saved yet</Kicker>
                <Display size={wide ? 46 : 30} color={c.text} style={s.sectionTitle}>
                  meet your model
                </Display>
                <Text style={s.lede}>
                  nothing saved yet. tap the little wardrobe icon on anything you like and pick a wardrobe for it — or make a new one for a trip, an
                  event, whatever. your model wears whatever you save; here it is in a few pieces from the shops, to show you how.
                </Text>
              </View>
              {examples.length > 0 && (
                <OutfitModel
                  items={examples.map(resolve)}
                  wide={wide}
                  width={inner}
                  priceNote="an example from the shops — prices checked with each one"
                  savedIds={savedIds}
                  onOpen={open}
                  onSave={saveToWardrobe}
                  actions={<Button label="start shopping" onPress={() => router.push('/shop/all')} arrow role="link" full={!wide} />}
                />
              )}
              {examples.length === 0 && (
                <View style={s.emptyActions}>
                  <WardrobeIcon size={30} color={Brand.red} />
                  <Button label="start shopping" onPress={() => router.push('/shop/all')} arrow role="link" />
                </View>
              )}
            </View>
          ) : (
            trying && (
              <Reveal style={s.section}>
                <View style={s.sectionHead}>
                  <Kicker>the fitting room</Kicker>
                  <Display size={wide ? 46 : 30} color={c.text} style={s.sectionTitle}>
                    try it on
                  </Display>
                </View>
                {filled.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabs} contentContainerStyle={s.tabsInner} accessibilityRole="radiogroup" accessibilityLabel="which wardrobe to try on">
                    {filled.map((cat) => {
                      const on = cat === trying;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setPicked(cat)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={`try on ${cat}`}
                          style={({ hovered }) => [s.tab, transition('background-color, border-color', Dur.fast), hovered && !on && s.tabHover, on && s.tabOn]}>
                          <Text style={[s.tabText, on && s.tabTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                            {cat.toLowerCase()}
                          </Text>
                          <Text style={[s.tabCount, on && s.tabTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                            {itemsIn(cat).length}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
                <OutfitModel
                  key={trying}
                  items={tryingItems}
                  wide={wide}
                  width={inner}
                  priceNote="prices from when you saved each piece"
                  onOpen={open}
                  actions={<Button label={`open ${trying.toLowerCase()}`} onPress={() => openWardrobe(trying)} arrow role="link" full={!wide} />}
                />
              </Reveal>
            )
          )}

          {/* Every wardrobe, as a card you can open. */}
          {categories.some((cat) => cat !== UNSORTED || itemsIn(cat).length > 0) && (
            <View style={s.section}>
              <View style={s.sectionHead}>
                <Kicker>{`${categories.length} ${categories.length === 1 ? 'wardrobe' : 'wardrobes'}`}</Kicker>
                <Display size={wide ? 46 : 30} color={c.text} style={s.sectionTitle}>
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

/** Up to three photos, fanned like cards in a hand; they spread when the card is pointed at. */
const FAN = [
  { rest: [{ translateX: -46 }, { translateY: 6 }, { rotate: '-9deg' }], spread: [{ translateX: -78 }, { translateY: 2 }, { rotate: '-14deg' }] },
  { rest: [{ translateX: 46 }, { translateY: 6 }, { rotate: '9deg' }], spread: [{ translateX: 78 }, { translateY: 2 }, { rotate: '14deg' }] },
  { rest: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }], spread: [{ translateX: 0 }, { translateY: -10 }, { scale: 1.04 }] },
];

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
  const things = `${items.length} ${items.length === 1 ? 'thing' : 'things'}`;
  // The newest piece goes on top of the fan, in the middle.
  const shown = items.slice(0, 3);
  const fan = shown.length === 1 ? [FAN[2]] : shown.length === 2 ? [FAN[0], FAN[1]] : FAN;
  const photos = shown.length === 3 ? [shown[1], shown[2], shown[0]] : shown;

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
          <Display size={26} color={Brand.red} lines={1} header={false}>
            {name}
          </Display>
          <Text style={s.cardMeta}>empty — move things in from here</Text>
        </View>
        <ArrowIcon size={20} color={Brand.red} weight={2} />
      </Pressable>
    );
  }

  return (
    // The card opens the wardrobe; its shopping-list button sits under it
    // as a sibling — on the web a button can't hold another button.
    <View style={[s.card, { width }, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.slow, stagger(order, 80))]}>
      <Pressable onPress={onOpen} accessible accessibilityRole="button" accessibilityLabel={`${name}, ${things}, ${spoken}`} accessibilityHint="opens the wardrobe">
        {({ hovered }) => (
          <>
            <View style={s.fan} importantForAccessibility="no-hide-descendants">
              {photos.map((it, i) => (
                <View key={it.id} style={[s.fanCard, transition('transform', Dur.slow, Ease.out), { transform: hovered ? fan[i].spread : fan[i].rest }]}>
                  <ProductImage listing={it} style={s.fanPhoto} iconSize={18} radius={6} />
                </View>
              ))}
              {items.length > 3 && (
                <View style={s.more}>
                  <Text style={s.moreText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    +{items.length - 3}
                  </Text>
                </View>
              )}
            </View>
            <View style={s.cardBody}>
              <View style={s.cardWords}>
                <Display size={28} color={Brand.red} lines={1} header={false}>
                  {name}
                </Display>
                <Text style={s.cardMeta}>{things}</Text>
              </View>
              <View style={[s.go, transition('background-color, transform', Dur.base, Ease.out), hovered && s.goHover]}>
                <ArrowIcon size={18} color={hovered ? Brand.offWhite : Brand.red} weight={2.2} />
              </View>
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
    sub: { fontFamily: Fonts.sansSemi, fontSize: 15, color: c.text, marginTop: 12 },
    basisRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' },
    basisText: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: c.textDim, flexShrink: 1 },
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
      fontSize: 15,
      color: c.text,
    },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    suggestionHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    suggestionText: { fontFamily: Fonts.sansSemi, fontSize: 13, color: c.text },

    section: { marginTop: 56 },
    sectionHead: { marginBottom: 24 },
    sectionTitle: { marginTop: 6 },
    lede: { fontFamily: Fonts.sans, fontSize: 15.5, color: c.textDim, lineHeight: 23, maxWidth: 640, marginTop: 12 },
    emptyActions: { alignItems: 'flex-start', gap: 16 },

    tabs: { marginBottom: 22, flexGrow: 0 },
    tabsInner: { gap: 8 },
    tab: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    tabHover: { borderColor: Brand.red },
    tabOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    tabText: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: c.text },
    tabCount: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: c.textDim },
    tabTextOn: { color: Brand.offWhite },

    list: { flexDirection: 'row', flexWrap: 'wrap' },
    card: { backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' },
    cardEmpty: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: 22, backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    cardEmptyHover: { borderColor: Brand.red },
    fan: { height: 214, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bgSunk, overflow: 'hidden' },
    fanCard: { position: 'absolute', width: 116, height: 150, borderRadius: 8, backgroundColor: c.card, padding: 4, boxShadow: '0 8px 22px rgba(30,27,24,0.16)' },
    fanPhoto: { flex: 1, borderRadius: 6, backgroundColor: c.bgSunk },
    more: { position: 'absolute', right: 12, top: 12, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    moreText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Brand.offWhite },
    cardBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
    cardWords: { flex: 1, gap: 3 },
    cardMeta: { fontFamily: Fonts.sansMedium, fontSize: 13.5, color: c.textDim },
    go: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    goHover: { backgroundColor: Brand.red, transform: [{ translateX: 3 }] },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: c.line, ...web({ cursor: 'pointer' }) },
    listRowHover: { backgroundColor: c.accentSoft },
    listText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 1.4, color: Brand.red, textTransform: 'uppercase' },
    listTotal: { fontFamily: Fonts.display, fontSize: 15, color: c.text },
  });
