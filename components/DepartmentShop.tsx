import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ErrorScreen } from '@/components/ErrorScreen';
import { FilterChip } from '@/components/FilterChip';
import { ChevronIcon, CloseIcon, PlusIcon, RulerIcon } from '@/components/icons/ShrooIcons';
import { CountUp } from '@/components/motion/CountUp';
import { Skeleton, SkeletonGrid } from '@/components/motion/Skeleton';
import { SearchTile } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { browseProducts, retryCatalog, type Product } from '@/constants/catalog';
import { fitFilterActive, fitsProfile } from '@/constants/fitFilter';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { departmentsOf, FILTERS, isKind, kindByKey, kindsFor, NO_FILTERS, sortAndFilter, SORTS, type ShopFilters, type ShopSort } from '@/constants/shopping';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { usePageScroll } from '@/hooks/usePageScroll';
import { useGridColumns, useIsWideWeb } from '@/hooks/useResponsive';

const PAGE_SIZE = 50;
const VIEWABILITY = { itemVisiblePercentThreshold: 35, minimumViewTime: 200 };
const keyOf = (p: Product) => p.id;
const group = (n: number) => n.toLocaleString('en-GB');

type Department = 'women' | 'men' | 'all';
const DEPARTMENTS: { key: Department; label: string }[] = [
  { key: 'women', label: 'women' },
  { key: 'men', label: 'men' },
  { key: 'all', label: 'everything' },
];

/** How far down the page (px) before the "back to top" pill shows itself. */
const TOP_PILL_AFTER = 700;

/**
 * The women's / men's shop (and "everything", both together) — a page of its
 * own, all about buying: a big title in the logo's face, which shop you're
 * in, the kinds of clothes as chips, the same sort and filters as search, and
 * a uniform grid where every piece shows shop, name and price in the same
 * place. Reached from the women / men panels on the home page and the menu.
 *
 * Everything that narrows the grid sits in labelled rows above it — "show",
 * "sort by", "only" — so there is nothing to open and nothing to learn. Tiles
 * fade up as they arrive, the count rolls to its new figure, and once you're
 * down the page a pill offers the way back up to the chips.
 *
 * Which page a product is on comes from `departmentsOf` (constants/shopping.ts):
 * what the shop said, else a clear word in its name, else both pages.
 */
export function DepartmentShop({ department }: { department: Department }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = useIsWideWeb();
  const baseCols = useGridColumns(2, 6);
  // "Smaller tiles": two more to a row, for scanning a lot at once.
  const [dense, setDense] = useState(false);
  const cols = wide && dense ? baseCols + 2 : baseCols;
  const edge = wide ? 32 : 14;
  const gap = wide ? 18 : 10;
  const colW = (width - edge * 2 - gap * (cols - 1)) / cols;
  const loadStatus = useCatalogLoadStatus();
  const ready = loadStatus === 'ready';
  const { savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();
  const { verify, resolve } = useLiveProducts();
  const { sizeTop, sizeBottom, measurements } = useStylePreferences();
  const fit = useMemo(() => ({ sizeTop, sizeBottom, measurements }), [sizeTop, sizeBottom, measurements]);
  const fitted = fitFilterActive(fit);

  // The menu opens these pages on a sub-section (`?kind=dresses`); follow it
  // whenever it changes, adjusted during render rather than in an effect.
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const wanted = typeof kindParam === 'string' && kindByKey.has(kindParam) ? kindParam : 'all';
  const [garment, setGarment] = useState<string>(wanted);
  const [followed, setFollowed] = useState(wanted);
  if (followed !== wanted) {
    setFollowed(wanted);
    setGarment(wanted);
  }
  const [sort, setSort] = useState<ShopSort>('relevance');
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  const [pages, setPages] = useState(1);

  // Every listing in the catalogue that belongs here (no cap — the home page
  // no longer has a feed, so these pages are where everything lives).
  const all = useMemo(
    () => (ready ? browseProducts({ limit: Number.MAX_SAFE_INTEGER }).filter((p) => department === 'all' || departmentsOf(p).includes(department)) : []),
    [ready, department],
  );
  // This department's sub-sections, as chips — only the ones it actually stocks.
  const garments = useMemo(
    () => [
      { key: 'all', label: department === 'all' ? 'everything' : `all ${department}` },
      ...kindsFor(department).filter((k) => all.filter((p) => isKind(p, k)).length >= 5),
    ],
    [all, department],
  );
  const results = useMemo(() => {
    const fitting = fitted ? all.filter((p) => fitsProfile(resolve(p), fit)) : all;
    const kind = kindByKey.get(garment);
    const ofKind = kind ? fitting.filter((p) => isKind(p, kind)) : fitting;
    return sortAndFilter(ofKind, resolve, sort, filters);
  }, [all, fit, fitted, resolve, sort, filters, garment]);
  const shown = useMemo(() => results.slice(0, pages * PAGE_SIZE), [results, pages]);
  const left = results.length - shown.length;
  const refined = sort !== 'relevance' || FILTERS.some((f) => filters[f.key]);

  // Any change of garment / sort / filter starts again from the first page.
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPages(1);
  };
  const reset = () => {
    setSort('relevance');
    setFilters(NO_FILTERS);
    setPages(1);
  };
  // The other shops keep the kind you're looking at when they stock it too.
  const goDepartment = (to: Department) => {
    if (to === department) return;
    const kind = kindByKey.get(garment);
    const keeps = !!kind && (to === 'all' || kind.departments.includes(to));
    router.push({ pathname: `/shop/${to}`, params: keeps ? { kind: garment } : {} });
  };

  // Ask the shops about what's on screen.
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: Product; isViewable: boolean }[] }) => {
      const ids = viewableItems.filter((v) => v.isViewable && v.item).map((v) => v.item!.id);
      if (ids.length) verify(ids);
    },
    [verify],
  );
  const firstIds = useMemo(() => shown.slice(0, 12).map((p) => p.id).join(','), [shown]);
  useEffect(() => {
    if (firstIds) verify(firstIds.split(','));
  }, [firstIds, verify]);

  // Each change of what's being looked at deals the grid in afresh: the
  // tiles' wrappers are keyed on it, so their entrance plays again.
  const deal = `${garment}|${sort}|${FILTERS.map((f) => (filters[f.key] ? 1 : 0)).join('')}`;
  const cellStyle = useMemo(() => ({ paddingHorizontal: gap / 2, paddingBottom: wide ? 34 : 24 }), [gap, wide]);
  const renderItem = useCallback(
    ({ item, index }: { item: Product; index: number }) => (
      <View style={cellStyle}>
        <View key={deal} style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.slow, stagger(index % (cols * 3), 45, 500))}>
          <SearchTile
            item={resolve(item)}
            width={colW}
            saved={savedIds.has(item.id)}
            onToggleSave={() => saveToWardrobe(resolve(item))}
            onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id } })}
          />
        </View>
      </View>
    ),
    [colW, cols, deal, resolve, savedIds, saveToWardrobe, router, cellStyle],
  );

  // The way back up: a pill that shows itself once the chips are out of
  // sight. Driven straight on the DOM, so scrolling never re-renders the grid.
  const screen = useRef<View>(null);
  const list = useRef<FlashListRef<Product>>(null);
  const pill = useRef<View>(null);
  const onScrolled = useCallback((top: number) => {
    const node = pill.current as unknown as HTMLElement | null;
    if (!node) return;
    const on = top > TOP_PILL_AFTER;
    node.style.opacity = on ? '1' : '0';
    node.style.visibility = on ? 'visible' : 'hidden';
    node.style.transform = on ? 'translate3d(0, 0, 0)' : 'translate3d(0, 16px, 0)';
  }, []);
  usePageScroll(screen, onScrolled, `${ready}|${cols}`);

  if (loadStatus === 'failed') {
    return (
      <ErrorScreen
        variant="offline"
        title="can’t load the shop"
        message="shroo couldn’t pull the catalogue just now. check your connection and try again."
        onRetry={() => void retryCatalog()}
      />
    );
  }

  const kind = kindByKey.get(garment);
  const title = kind ? kind.label : department === 'all' ? 'everything' : department;
  const kicker = kind
    ? department === 'all'
      ? 'every indie shop'
      : `${department}’s`
    : department === 'all'
      ? 'independent shops, one place'
      : `the ${department}’s shop`;
  // Noot's capitals are a little over half as wide as they are tall: the biggest
  // size that keeps the title on one line on a desktop, two on a phone.
  const titleSize = wide ? Math.round(Math.max(56, Math.min(132, (width - edge * 2 - 300) / (title.length * 0.6)))) : title.length <= 8 ? 60 : title.length <= 12 ? 46 : 36;

  if (!ready) {
    return (
      <View style={s.screen}>
        <View style={{ paddingHorizontal: edge, paddingTop: wide ? 44 : 24 }}>
          <Skeleton width={150} height={12} radius={6} />
          <Skeleton width={wide ? 460 : 230} height={wide ? 112 : 54} radius={8} style={s.ghostTitle} />
          <View style={s.ghostChips}>
            {[96, 84, 70, 92, 78, 110].slice(0, wide ? 6 : 3).map((w, i) => (
              <Skeleton key={i} width={w} height={38} radius={19} />
            ))}
          </View>
          <SkeletonGrid columns={cols} tileWidth={colW} gap={gap} rows={2} />
        </View>
      </View>
    );
  }

  const garmentChips = garments.map((g) => <FilterChip key={g.key} label={g.label} on={garment === g.key} onPress={() => change(setGarment)(g.key)} />);
  const sortChips = SORTS.map((o) => <FilterChip key={o.key} label={o.label} on={sort === o.key} onPress={() => change(setSort)(o.key)} />);
  const filterChips = FILTERS.map((f) => (
    <FilterChip key={f.key} label={f.label} toggle on={filters[f.key]} onPress={() => change(setFilters)({ ...filters, [f.key]: !filters[f.key] })} />
  ));

  const header = (
    <View style={{ paddingHorizontal: gap / 2, paddingTop: wide ? 36 : 20, paddingBottom: wide ? 30 : 18 }}>
      {/* Which shop. */}
      <View style={s.doors} accessibilityRole="tablist" accessibilityLabel="which shop">
        {DEPARTMENTS.map((d) => {
          const on = d.key === department;
          return (
            <Pressable
              key={d.key}
              onPress={() => goDepartment(d.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={d.key === 'all' ? 'shop everything' : `shop ${d.label}`}
              style={({ hovered }) => [s.door, transition('background-color', Dur.fast), on && s.doorOn, hovered && !on && s.doorHover]}>
              <Text style={[s.doorText, on && s.doorTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                {d.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* What you're looking at, and how much of it there is. */}
      <View style={[s.titleRow, wide && s.titleRowWide]}>
        <View key={title} style={[s.titleBlock, enter({ opacity: 0, transform: 'translate3d(0, 26px, 0)' }, Dur.reveal)]}>
          <Kicker>{kicker}</Kicker>
          <Display size={titleSize} color={Brand.red} lines={wide ? undefined : 2} style={s.title}>
            {title}
          </Display>
        </View>
        <View style={[s.tally, wide && s.tallyWide]} accessible accessibilityLabel={`${group(results.length)} ${results.length === 1 ? 'piece' : 'pieces'}${fitted ? ' that fit you' : ''}`}>
          <CountUp value={results.length} ms={700} style={[s.tallyValue, { fontSize: wide ? 54 : 30, lineHeight: wide ? 52 : 30, paddingTop: wide ? 6 : 3 }]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} />
          <Text style={s.tallyLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {results.length === 1 ? 'piece' : 'pieces'}
            {fitted ? ' that fit you' : ''}
          </Text>
        </View>
      </View>

      {fitted && (
        <Pressable onPress={() => router.push('/style')} accessibilityRole="link" accessibilityLabel="only showing your sizes. change your sizes" style={({ hovered }) => [s.fit, transition('border-color', Dur.fast), hovered && s.fitHover]}>
          <RulerIcon size={17} color={Brand.red} />
          <Text style={s.fitText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            only showing your sizes
          </Text>
          <Text style={s.fitLink} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            change
          </Text>
        </Pressable>
      )}

      {/* The three ways to narrow it — labelled rows on a desktop, sliding rails on a phone. */}
      {wide ? (
        <View style={s.refine}>
          <View style={s.refineRow}>
            <Text style={s.refineLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              show
            </Text>
            <View style={s.chips}>{garmentChips}</View>
          </View>
          <View style={[s.refineRow, s.refineRule]}>
            <Text style={s.refineLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              sort by
            </Text>
            <View style={s.chips}>{sortChips}</View>
            <Text style={[s.refineLabel, s.refineLabelInline]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              only
            </Text>
            <View style={s.chips}>{filterChips}</View>
            <View style={s.refineEnd}>
              {refined && <Button label="reset" onPress={reset} variant="quiet" size="sm" icon={(color) => <CloseIcon size={14} color={color} weight={2.4} />} accessibilityLabel="reset sort and filters" />}
              <View style={s.density} accessibilityRole="radiogroup" accessibilityLabel="tile size">
                {[false, true].map((d) => {
                  const on = dense === d;
                  return (
                    <Pressable
                      key={String(d)}
                      onPress={() => setDense(d)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={d ? 'smaller tiles' : 'bigger tiles'}
                      style={({ hovered }) => [s.densityBtn, transition('background-color', Dur.fast), on && s.densityOn, hovered && !on && s.densityHover]}>
                      <Tiles across={d ? 3 : 2} color={on ? Brand.offWhite : c.text} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      ) : (
        <View style={s.rails}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -edge }} contentContainerStyle={[s.rail, { paddingHorizontal: edge }]} accessibilityLabel="kinds of clothes">
            {garmentChips}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -edge }} contentContainerStyle={[s.rail, { paddingHorizontal: edge }]} accessibilityLabel="sort and filters">
            {sortChips}
            <View style={s.divider} />
            {filterChips}
          </ScrollView>
        </View>
      )}
    </View>
  );

  return (
    <View ref={screen} style={s.screen}>
      <FlashList
        ref={list}
        key={cols}
        data={shown}
        renderItem={renderItem}
        keyExtractor={keyOf}
        numColumns={cols}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        drawDistance={400}
        contentContainerStyle={{ paddingHorizontal: edge - gap / 2 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={s.empty}>
            <Display size={wide ? 46 : 30} color={c.text} align="center">
              nothing matches
            </Display>
            <Text style={s.emptyText}>nothing here matches all of that.</Text>
            <Button
              label="clear filters"
              onPress={() => {
                setGarment('all');
                setFilters(NO_FILTERS);
                setPages(1);
              }}
              variant="outline"
              style={s.centred}
            />
          </View>
        }
        ListFooterComponent={
          <View style={{ marginHorizontal: -(edge - gap / 2) }}>
            {results.length > 0 && (
              <View style={s.more}>
                <Text style={s.seen} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {left > 0 ? `you’ve seen ${group(shown.length)} of ${group(results.length)}` : `that’s all ${group(results.length)}`}
                </Text>
                <View style={s.track}>
                  <View style={[s.trackFill, { width: `${Math.max(2, Math.round((shown.length / results.length) * 100))}%` }, transition('width', Dur.reveal)]} />
                </View>
                {left > 0 && (
                  <Button
                    label="view more"
                    onPress={() => setPages((p) => p + 1)}
                    size="lg"
                    icon={(color) => <PlusIcon size={17} color={color} weight={2.2} />}
                    accessibilityLabel={`view more, ${left} more pieces`}
                    style={s.centred}
                  />
                )}
              </View>
            )}
            <SiteFooter />
          </View>
        }
      />
      {Platform.OS === 'web' && (
        <View ref={pill} style={s.pillWrap} pointerEvents="box-none">
          <Pressable
            onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
            accessibilityRole="button"
            accessibilityLabel="back to the top"
            style={({ hovered, pressed }) => [s.pill, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.pillHover, pressed && s.pillPressed]}>
            <ChevronIcon direction="up" size={16} color={Brand.offWhite} weight={2.4} />
            <Text style={s.pillText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
              {wide ? 'back to the filters' : 'top'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** The tile-size switch's two marks: a 2×2 and a 3×3 of little squares. */
function Tiles({ across, color }: { across: number; color: string }) {
  const side = across === 2 ? 6 : 3.5;
  return (
    <View style={{ width: 15, height: 15, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' }}>
      {Array.from({ length: across * across }, (_, i) => (
        <View key={i} style={{ width: side, height: side, borderRadius: 1, backgroundColor: color }} />
      ))}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    centred: { alignSelf: 'center' },
    ghostTitle: { marginTop: 16 },
    ghostChips: { flexDirection: 'row', gap: 8, marginTop: 26, marginBottom: 30 },

    // women | men | everything — one pill, the shop you're in filled red.
    doors: { flexDirection: 'row', alignSelf: 'flex-start', padding: 4, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, gap: 2 },
    door: { height: 34, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    doorOn: { backgroundColor: Brand.red },
    doorHover: { backgroundColor: c.accentSoft },
    doorText: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 1.6, color: c.text, textTransform: 'uppercase' },
    doorTextOn: { color: Brand.offWhite },

    titleRow: { marginTop: 26, gap: 10 },
    titleRowWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 34, gap: 32 },
    titleBlock: { flexShrink: 1 },
    title: { marginTop: 8 },
    tally: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    tallyWide: { flexDirection: 'column', alignItems: 'flex-end', gap: 2, paddingBottom: 6 },
    // The logo's face: its figures are all one width, so the count doesn't jiggle as it rolls.
    tallyValue: { fontFamily: Fonts.logo, color: Brand.red, letterSpacing: -1.5 },
    tallyLabel: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, color: c.text, textTransform: 'uppercase' },

    fit: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, height: 38, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.accentSoft, borderWidth: 1.5, borderColor: 'transparent', marginTop: 18 },
    fitHover: { borderColor: Brand.red },
    fitText: { fontFamily: Fonts.sansSemi, fontSize: 13, color: c.text },
    fitLink: { fontFamily: Fonts.sansBold, fontSize: 13, color: Brand.red, textDecorationLine: 'underline' },

    refine: { marginTop: 30, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: Brand.red },
    refineRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, paddingVertical: 14 },
    refineRule: { borderTopWidth: 1, borderColor: c.line },
    refineLabel: { width: 74, fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2.4, color: Brand.red, textTransform: 'uppercase' },
    refineLabelInline: { width: undefined, marginLeft: 18 },
    refineEnd: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, flexShrink: 1 },
    density: { flexDirection: 'row', padding: 3, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, gap: 2 },
    densityBtn: { width: 34, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    densityOn: { backgroundColor: Brand.red },
    densityHover: { backgroundColor: c.accentSoft },

    rails: { marginTop: 18, gap: 10 },
    rail: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    divider: { width: 1.5, height: 22, backgroundColor: c.lineStrong, marginHorizontal: 4 },

    empty: { alignItems: 'center', gap: 14, paddingVertical: 72 },
    emptyText: { fontFamily: Fonts.sansMedium, fontSize: 15, color: c.textDim, marginBottom: 6 },

    more: { alignItems: 'center', paddingTop: 18, paddingBottom: 44, gap: 14 },
    seen: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, color: c.textDim, textTransform: 'uppercase' },
    track: { width: 220, height: 3, borderRadius: 2, backgroundColor: c.bgSunk, overflow: 'hidden', marginBottom: 10 },
    trackFill: { height: 3, backgroundColor: Brand.red },

    pillWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 22,
      alignItems: 'center',
      opacity: 0,
      ...web({ transitionProperty: 'opacity, transform, visibility', transitionDuration: `${Dur.base}ms`, transitionTimingFunction: Ease.out }),
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 44,
      paddingHorizontal: 20,
      borderRadius: 999,
      backgroundColor: Brand.red,
      boxShadow: '0 10px 28px rgba(200, 36, 43, 0.34)',
      ...web({ cursor: 'pointer' }),
    },
    pillHover: { transform: [{ translateY: -2 }], boxShadow: '0 14px 34px rgba(200, 36, 43, 0.42)' },
    pillPressed: { transform: [{ scale: 0.96 }] },
    pillText: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 1.4, color: Brand.offWhite, textTransform: 'uppercase' },
  });
