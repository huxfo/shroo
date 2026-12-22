import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ErrorScreen } from '@/components/ErrorScreen';
import { ProductTile, tileImageHeight, type TileItem } from '@/components/ProductTile';
import { EditorialHeader } from '@/components/editorial/EditorialHeader';
import { FilterChip } from '@/components/FilterChip';
import { ShopDock } from '@/components/home/ShopDock';
import { CloseIcon, RulerIcon, SearchIcon } from '@/components/icons/ShrooIcons';
import { Skeleton } from '@/components/motion/Skeleton';
import { SearchTile } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { SHOWCASE } from '@/constants/editorial/showcase';
import { magazine } from '@/constants/editorial/stories';
import { FILTERS, isKind, kindByKey, NO_FILTERS, sortAndFilter, SORTS, type ShopFilters, type ShopSort } from '@/constants/shopping';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { LandingPage } from '@/components/web/LandingPage';
import type { RailCategory } from '@/components/home/CategoryRail';
import { browseProducts, getCatalogProduct, listRetailers, newArrivalProducts, retryCatalog, searchProducts } from '@/constants/catalog';
import { reportError } from '@/constants/errorReporting';
import { fitFilterActive, fitsProfile, yourSizeFor } from '@/constants/fitFilter';
import { recommendedFeed } from '@/constants/recommend';
import { Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { isWebGateActive } from '@/constants/webGate';
import { useSearch } from '@/contexts/SearchContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus, useCatalogPreviewVersion } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useGridColumns, useIsWideWeb } from '@/hooks/useResponsive';

/** A tile counts as "on screen" once a third of it is, for ~200ms. */
const VIEWABILITY = { itemVisiblePercentThreshold: 35, minimumViewTime: 200 };

const GAP = 7;
const EDGE = 10;
const MAX_ITEMS = 400;
/** Items per page of the feed before "view more" — so the site footer is reachable. */
const PAGE_SIZE = 50;

const keyExtractor = (it: TileItem) => it.id;

/** How many pieces each of the home page's two rails of listings holds. */
const RAIL_SIZE = 12;

/**
 * The home page's two short rows of listings, taken from the top of the
 * feed — at most a few from any one shop, and dealt alternately, so each
 * row is a spread of labels rather than a run from one.
 */
function railsFrom(feed: TileItem[]): { fresh: TileItem[]; more: TileItem[] } {
  const perBrand = new Map<string, number>();
  const fresh: TileItem[] = [];
  const more: TileItem[] = [];
  for (const it of feed) {
    const n = perBrand.get(it.brand) ?? 0;
    if (n >= 4) continue;
    perBrand.set(it.brand, n + 1);
    (fresh.length <= more.length && fresh.length < RAIL_SIZE ? fresh : more).push(it);
    if (fresh.length >= RAIL_SIZE && more.length >= RAIL_SIZE) break;
  }
  return { fresh, more: more.slice(0, RAIL_SIZE) };
}


const PANEL_SKIP = new Set(['True Classic', 'Mack Weldon']);

/** The sections on the home page's "shop by category" rail, in order. */
const RAIL_KINDS = ['dresses', 'jackets', 'knitwear', 'jeans', 't-shirts', 'shirts', 'trousers', 'shoes', 'skirts', 'hoodies'];

/**
 * The rail's cards and the home page's numbers, read off the loaded
 * catalogue: each section's real count and one of its pieces for a photo,
 * and how many pieces there are in all. Sections with too little in them
 * are left off.
 */
/** How many shops the top banner names for their newest pieces. */
const NEW_RELEASE_SHOPS = 3;

function readCatalogueIndex(): { categories: RailCategory[]; pieces: number; newFrom: string[] } {
  const all = browseProducts({ limit: Number.MAX_SAFE_INTEGER });
  const categories = RAIL_KINDS.flatMap((key) => {
    const kind = kindByKey.get(key);
    if (!kind) return [];
    const of = all.filter((p) => isKind(p, kind));
    return of.length >= 5 ? [{ key, label: kind.label, count: of.length, product: of[0] }] : [];
  });
  // The shops that most recently added something, by their own dates, for
  // the banner's "<shop> new releases!" messages.
  const newFrom: string[] = [];
  for (const p of newArrivalProducts({ limit: 300 })) {
    if (!newFrom.includes(p.brand)) newFrom.push(p.brand);
    if (newFrom.length >= NEW_RELEASE_SHOPS) break;
  }
  return { categories, pieces: all.length, newFrom };
}

/** The Manchester labels featured at the top of the browse page. */
const MANCHESTER_BRANDS = SHOPIFY_STORES.filter((s) => s.city === 'Manchester').map((s) => s.brand);

/**
 * One styled photo each for the women / men panels and each Manchester label:
 * a product's third photo (usually the on-location shot), clothes only.
 */
function pickPanelImages(): Record<string, string> {
  const out: Record<string, string> = {};
  const pool = browseProducts({ limit: 4000 }).filter(
    (p) => (p.images?.length ?? 0) >= 3 && !/\b(bra|bralette|brief|thong|knicker|bikini|swim|boxer|sock|cap|hat|bag|wallet|belt|flask|bottle|mug|cup|tumbler|candle|book|poster|print|keyring|sticker|towel|blanket|umbrella|brooch|earring|necklace|bracelet|pin|badge|scarf|glove)s?\b/i.test(p.title),
  );
  const shot = (p: (typeof pool)[number]) => p.images![Math.min(2, p.images!.length - 1)];
  // Women / men photos come only from shops that sell just that department,
  // so a unisex piece shot on the other gender never fronts the panel.
  // (Not True Classic or Mack Weldon: their lifestyle shots often pair the
  // model with someone else, or are underwear.)
  const singleDepartment = new Map(
    SHOPIFY_STORES.filter((st) => st.department && !PANEL_SKIP.has(st.brand)).map((st) => [st.brand, st.department]),
  );
  for (const p of pool) {
    const dept = singleDepartment.get(p.brand);
    if (dept && !out[dept] && (!p.gender || p.gender === dept)) out[dept] = shot(p);
    if (MANCHESTER_BRANDS.includes(p.brand) && !out[p.brand]) out[p.brand] = shot(p);
  }
  return out;
}

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * "/" is the one gated-web route that still has to render *something* other
 * than a redirect (see `constants/webGate.ts`) — the landing pitch instead
 * of the real feed. A thin wrapper with no hooks of its own, so which
 * component actually mounts never depends on a hook having already run.
 */
export default function DiscoverScreen() {
  if (isWebGateActive()) return <LandingPage />;
  return <RealDiscoverScreen />;
}

function RealDiscoverScreen() {
  const router = useRouter();
  const screen = useRef<View>(null);
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const { query, descriptors, submitted, setSearch, clear } = useSearch();
  const { savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();
  const { verify, resolve } = useLiveProducts();
  const { sizes: fit } = useStylePreferences();
  const { entries: searchHistory, record } = useSearchHistory();

  // Searches have their own address (`/?q=denim+jacket`), so a result can be
  // shared or bookmarked. A link with ?q= runs that search; running or
  // clearing one keeps the address bar in step.
  const { q: linkedQuery } = useLocalSearchParams<{ q?: string }>();
  const fromLink = typeof linkedQuery === 'string' ? linkedQuery.trim().slice(0, 200) : '';
  const appliedLink = useRef(false);
  useEffect(() => {
    if (appliedLink.current) return;
    appliedLink.current = true;
    if (fromLink && !(submitted && query === fromLink)) setSearch(fromLink, []);
  }, [fromLink, submitted, query, setSearch]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !appliedLink.current) return;
    if (window.location.pathname !== '/') return;
    const want = submitted && query.trim() ? `/?q=${encodeURIComponent(query.trim())}` : '/';
    if (`${window.location.pathname}${window.location.search}` !== want) window.history.replaceState(window.history.state, '', want);
  }, [submitted, query]);

  const COLS = useGridColumns(2, 5);
  // The menu, search and wardrobe / profile live in the top bar
  // (`components/web/SiteHeader.tsx`), on the same line as the logo.
  const isWideWeb = useIsWideWeb();
  const colW = (width - EDGE * 2 - GAP * (COLS - 1)) / COLS;

  // Bumped by "try again" so the feed below is worked out afresh.
  const [reloadKey, setReloadKey] = useState(0);

  // On native the discovery index is bundled and real the instant this
  // screen mounts. On the web export it's downloaded lazily, off the critical
  // JS bundle (`constants/catalog/live/catalogData.web.ts`): `loading` until
  // that resolves, `failed` if it couldn't (server and bundled list both
  // unreachable) — never an endless spinner. See `constants/catalog/README.md`.
  // The home page shows the starter pieces while the rest arrives in the
  // background; a search needs every piece, so it asks for them now.
  const loadStatus = useCatalogLoadStatus(submitted);
  const catalogReady = loadStatus === 'ready';
  // "Try again" really downloads the list again, and re-runs the feed.
  const retry = useCallback(() => {
    void retryCatalog();
    setReloadKey((k) => k + 1);
  }, []);

  // On the website a small starter list lands before the full one, so the
  // feed can show straight away. Search still waits for everything, so it
  // never says "nothing matched" about pieces that simply haven't arrived.
  const previewVersion = useCatalogPreviewVersion();
  const shownEarly = useRef<TileItem[]>([]);

  const { feed, failed } = useMemo<{ feed: TileItem[]; failed: boolean }>(() => {
    try {
      if (!catalogReady) {
        if (submitted || previewVersion <= 0) return { feed: [], failed: false };
        const early = recommendedFeed(searchHistory, MAX_ITEMS);
        shownEarly.current = early;
        return { feed: early, failed: false };
      }
      let items = submitted
        ? searchProducts(query, { descriptors, limit: MAX_ITEMS })
        : recommendedFeed(searchHistory, MAX_ITEMS);
      // Keep what was already on screen where it was when the rest arrives,
      // so the feed doesn't reshuffle under someone's thumb.
      if (!submitted && shownEarly.current.length) {
        const early = shownEarly.current;
        const seen = new Set(early.map((p) => p.id));
        items = [...early, ...items.filter((p) => !seen.has(p.id))].slice(0, MAX_ITEMS);
      }
      return { feed: items, failed: false };
    } catch (e) {
      // `query` itself never goes in `detail` — it's what the user typed, not
      // a breadcrumb; see the "never user content" rule on `ErrorContext`.
      reportError(e, { scope: 'catalog', detail: { op: submitted ? 'search' : 'browse', queryLength: query.length } });
      return { feed: [], failed: true };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, query, descriptors, reloadKey, searchHistory, catalogReady, previewVersion]);

  // Still downloading the list (web only, briefly) — distinct from a failed
  // download, and from a loaded list that turned out empty.
  const indexLoading = loadStatus === 'loading' && !failed && (submitted || feed.length === 0);
  // Unavailable: the download failed, building the feed threw, or the list
  // loaded but browse came back empty.
  const catalogUnavailable = loadStatus === 'failed' || failed || (catalogReady && !submitted && feed.length === 0);
  const noMatches = submitted && !failed && catalogReady && feed.length === 0;

  // 'both' and 'new' are every retailer, unfiltered — "new in" is explicitly
  // both departments, not a third gender. 'women'/'men' keep only what a shop
  // itself tagged that way; see `contexts/DepartmentContext.tsx`.
  // The home feed is everything; women / men have pages of their own (`app/shop/`).
  const deptFeed = feed;

  /**
   * The fit profile only ever removes something once a shop has confirmed the
   * size that would fit isn't in stock — see `constants/fitFilter.ts`. Most
   * items start unverified, so this mostly does nothing until `verify()`
   * below lands real data; from then on a non-fitting item drops out of view
   * rather than sitting in the feed unreachable.
   */
  const visibleFeed = useMemo(
    () => (fitFilterActive(fit) ? deptFeed.filter((it) => fitsProfile(resolve(it), fit)) : deptFeed),
    [deptFeed, fit, resolve],
  );

  const fitEmpty = submitted && !catalogUnavailable && !noMatches && deptFeed.length > 0 && visibleFeed.length === 0;

  // Stable handlers — the list passes these straight through, so tiles never get
  // a fresh closure and `ProductTile`'s memo keeps holding.
  const openItem = useCallback(
    (item: TileItem) => {
      router.push({ pathname: '/listing/[id]', params: { id: item.id } });
    },
    [router],
  );
  const saveItem = useCallback(
    (item: TileItem) => {
      // Save the verified copy when we have one, so the wardrobe records a real
      // price rather than an unchecked placeholder.
      saveToWardrobe(resolve(item));
    },
    [saveToWardrobe, resolve],
  );

  /**
   * Ask the shops about the tiles that just came into view. This is what turns
   * the feed from an index into live data; see `useLiveProducts`.
   */
  // `verify` is stable across renders (see `useLiveProducts`), so this keeps a
  // stable identity for the list.
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: TileItem; isViewable: boolean }[] }) => {
      const ids = viewableItems.filter((v) => v.isViewable && v.item).map((v) => v.item!.id);
      if (ids.length) verify(ids);
    },
    [verify],
  );

  // The first screenful never fires a viewability change, so prime it directly.
  // `verify` de-duplicates ids itself, so re-running this is harmless.
  // Search is about efficiency: sort by price and narrow to what matters,
  // applied to the shops' live answers where they're in.
  const [sort, setSort] = useState<ShopSort>('relevance');
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  // A search names the browser tab after itself, so a shared or bookmarked result reads as one.
  useEffect(() => {
    // Tabs stay mounted behind other pages; only name the tab while the home page is showing.
    if (Platform.OS !== 'web' || window.location.pathname !== '/') return;
    document.title = (submitted && query ? `${query} · shroo` : 'shroo').toLowerCase();
  }, [submitted, query]);

  const resultFeed = useMemo(
    () => (submitted ? sortAndFilter(visibleFeed, resolve, sort, filters) : visibleFeed),
    [submitted, visibleFeed, resolve, sort, filters],
  );
  const filtersOn = filters.sale || filters.inStock || filters.under50;

  // Pages of PAGE_SIZE, then "view more". Back to the first page whenever the
  // feed itself changes (a search, a department) — tracked by key rather than
  // reset in an effect.
  const feedKey = `${submitted ? query : ''}|${descriptors.join(',')}|${sort}|${JSON.stringify(filters)}`;
  const [paging, setPaging] = useState({ key: feedKey, pages: 1 });
  const pages = paging.key === feedKey ? paging.pages : 1;
  const pagedFeed = useMemo(() => resultFeed.slice(0, pages * PAGE_SIZE), [resultFeed, pages]);
  const hasMore = submitted && resultFeed.length > pagedFeed.length;

  // Browsing is the magazine: stories, plus a few hand-picked pieces on
  // display — no product feed. Every listing lives on the shop pages
  // (everything / women / men), one tap away.
  const mag = useMemo(() => magazine(), []);
  const shopNow = useCallback(() => router.push('/shop/all'), [router]);
  const showcase = useMemo(
    () =>
      catalogReady
        ? SHOWCASE.flatMap((entry) => {
            const product = getCatalogProduct(entry.id);
            if (!product) return [];
            const live = resolve(product);
            return [
              {
                id: entry.id,
                brand: live.brand,
                name: live.title,
                image: entry.image,
                price: live.price,
                wasPrice: live.wasPrice,
                onPress: () => router.push({ pathname: '/listing/[id]', params: { id: entry.id } }),
              },
            ];
          })
        : [],
    [catalogReady, resolve, router],
  );
  const showcaseIds = useMemo(() => showcase.map((p) => p.id).join(','), [showcase]);
  useEffect(() => {
    if (showcaseIds) verify(showcaseIds.split(','));
  }, [showcaseIds, verify]);

  // Women / men panels at the very top, and the Manchester labels — each with
  // a styled shot from that part of the catalogue (a product's later photo,
  // usually the on-location one). Picked once the catalogue is in.
  const panelImages = useMemo(() => (catalogReady ? pickPanelImages() : {}), [catalogReady]);
  // The women / men photos are picked nightly and listed in the small catalogue
  // index, so they show straight away instead of after the whole catalogue is in.
  const [earlyPanels, setEarlyPanels] = useState<Partial<Record<'women' | 'men', string>>>({});
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let live = true;
    fetch('/catalog/index.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((idx: { panels?: Partial<Record<'women' | 'men', unknown>> } | null) => {
        const p = idx?.panels ?? {};
        const ok = (u: unknown): u is string => typeof u === 'string' && u.startsWith('https://');
        if (live) setEarlyPanels({ ...(ok(p.women) ? { women: p.women } : {}), ...(ok(p.men) ? { men: p.men } : {}) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const departmentPanels = (['women', 'men'] as const).map((d) => ({ label: d, image: earlyPanels[d] ?? panelImages[d] }));
  const shopDepartment = useCallback((d: string) => router.push(d === 'men' ? '/shop/men' : '/shop/women'), [router]);
  const manchesterBrands = useMemo(
    () =>
      MANCHESTER_BRANDS.map((brand) => ({
        label: brand,
        image: panelImages[brand],
        onPress: () => setSearch(brand, []),
      })),
    [panelImages, setSearch],
  );
  // The home page's own search field and trending chips: the same search as
  // the bar's, remembered in the same history.
  const searchFor = useCallback(
    (q: string) => {
      setSearch(q, []);
      record(q, []);
    },
    [setSearch, record],
  );
  const catalogueIndex = useMemo(() => (catalogReady ? readCatalogueIndex() : { categories: [], pieces: 0, newFrom: [] }), [catalogReady]);
  const shopCount = useMemo(() => (catalogReady ? listRetailers().length : 0), [catalogReady]);
  const shopCategory = useCallback((key: string) => router.push({ pathname: '/shop/all', params: { kind: key } }), [router]);
  const viewMore = useCallback(() => setPaging({ key: feedKey, pages: pages + 1 }), [feedKey, pages]);

  // The home page's listings: two short rails, checked with their shops as
  // soon as they're picked so their prices are confirmed ones. (A search's
  // first screenful is primed the same way.)
  const railPicks = useMemo(() => (submitted ? { fresh: [], more: [] } : railsFrom(visibleFeed)), [submitted, visibleFeed]);
  const rails = useMemo(() => ({ fresh: railPicks.fresh.map(resolve), more: railPicks.more.map(resolve) }), [railPicks, resolve]);
  const firstIds = useMemo(
    () => (submitted ? visibleFeed.slice(0, 12) : [...railPicks.fresh, ...railPicks.more]).map((it) => it.id).join(','),
    [submitted, visibleFeed, railPicks],
  );
  useEffect(() => {
    if (firstIds) verify(firstIds.split(','));
  }, [firstIds, verify]);

  const renderItem = useCallback(
    ({ item }: { item: TileItem }) => {
      const live = resolve(item);
      if (submitted) {
        return (
          <View style={s.cell}>
            <SearchTile item={live} fit={yourSizeFor(live, fit)?.level} width={colW} saved={savedIds.has(item.id)} onToggleSave={() => saveItem(item)} onPress={() => openItem(item)} />
          </View>
        );
      }
      return (
        <View style={s.cell}>
          <ProductTile
            item={live}
            fit={yourSizeFor(live, fit)?.level}
            width={colW}
            imageHeight={tileImageHeight(item, colW)}
            saved={savedIds.has(item.id)}
            onToggleSave={() => saveItem(item)}
            onPress={() => openItem(item)}
          />
        </View>
      );
    },
    [colW, savedIds, openItem, saveItem, resolve, s.cell, submitted, fit],
  );

  return (
    <View ref={screen} style={s.screen}>
      <View style={s.listWrap}>
        {indexLoading ? (
          // The shape of the page that's coming: the two shops, then search.
          <View style={s.loading} accessibilityLabel="loading the catalogue" accessibilityRole="progressbar">
            <View style={s.loadingPanels}>
              <Skeleton height={isWideWeb ? 520 : 320} radius={0} style={s.loadingPanel} />
              <Skeleton height={isWideWeb ? 520 : 320} radius={0} style={s.loadingPanel} />
            </View>
            <View style={s.loadingBand}>
              <Skeleton width={180} height={12} radius={6} />
              <Skeleton width="62%" height={isWideWeb ? 46 : 30} radius={8} />
              <Skeleton width="86%" height={60} radius={30} />
            </View>
          </View>
        ) : catalogUnavailable ? (
          <ErrorScreen
            variant="offline"
            title="can’t load the feed"
            message="shroo couldn’t pull the catalogue just now. check your connection and try again."
            onRetry={retry}
          />
        ) : noMatches ? (
          <View style={s.noMatches}>
            <View style={s.emptyIcon}>
              <SearchIcon size={26} color={c.primary} />
            </View>
            <Display size={TextSize.medium} color={c.text} align="center">
              no matches
            </Display>
            <Text style={s.noMatchesText}>
              nothing matched “{[query, ...descriptors].join(' ')}”. try fewer or different words.
            </Text>
            <Button label="clear search" onPress={clear} variant="outline" style={s.emptyBtn} />
          </View>
        ) : fitEmpty ? (
          <View style={s.noMatches}>
            <View style={s.emptyIcon}>
              <RulerIcon size={26} color={c.primary} />
            </View>
            <Text style={s.noMatchesText}>
              nothing in stock right now in your size, among what’s been checked so far, keep scrolling or widen your
              fit.
            </Text>
            <Button label="edit your fit" onPress={() => router.push('/style')} variant="outline" style={s.emptyBtn} />
          </View>
        ) : (
          <FlashList
            // Browse: free-form masonry. Search: a uniform grid (remounted, as
            // the layout mode can't change on a live list).
            key={submitted ? 'search' : 'browse'}
            data={submitted ? pagedFeed : []}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            masonry={!submitted}
            numColumns={COLS}
            optimizeItemArrangement={!submitted}
            ListHeaderComponent={
              submitted ? (
                <View style={s.searchHead}>
                  <View style={s.searchHeadTop}>
                    <View style={s.searchHeadWords}>
                      <Kicker>
                        {`${resultFeed.length.toLocaleString('en-GB')}${feed.length >= MAX_ITEMS ? '+' : ''} ${resultFeed.length === 1 ? 'result' : 'results'} for`}
                      </Kicker>
                      <Display size={isWideWeb ? TextSize.large : TextSize.medium} color={c.text} lines={2} style={s.searchTitle}>
                        {[query, ...descriptors].join(' ')}
                      </Display>
                    </View>
                    <Button label="clear search" onPress={clear} variant="outline" size="sm" icon={(color) => <CloseIcon size={14} color={color} weight={2.2} />} />
                  </View>
                  <View style={s.chipRow}>
                    <Text style={s.chipLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      sort
                    </Text>
                    {SORTS.map((o) => (
                      <FilterChip key={o.key} label={o.label} on={sort === o.key} onPress={() => setSort(o.key)} />
                    ))}
                    <View style={s.chipDivider} />
                    <Text style={s.chipLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      show only
                    </Text>
                    {FILTERS.map((f) => (
                      <FilterChip key={f.key} label={f.label} on={filters[f.key]} onPress={() => setFilters((x) => ({ ...x, [f.key]: !x[f.key] }))} />
                    ))}
                  </View>
                </View>
              ) : (
                <View style={s.fullBleed}>
                  <EditorialHeader
                    width={width}
                    wide={isWideWeb}
                    departments={departmentPanels}
                    onDepartment={shopDepartment}
                    onSearch={searchFor}
                    categories={catalogueIndex.categories}
                    onCategory={shopCategory}
                    shops={shopCount}
                    pieces={catalogueIndex.pieces}
                    newFrom={catalogueIndex.newFrom}
                    cover={mag.cover}
                    features={mag.features}
                    manchesterBrands={manchesterBrands}
                    manchesterStories={mag.manchester}
                    journal={mag.journal}
                    showcase={showcase}
                    rails={rails}
                    savedIds={savedIds}
                    onOpenPiece={openItem}
                    onSavePiece={saveItem}
                    onShop={shopNow}
                  />
                </View>
              )
            }
            ListEmptyComponent={
              submitted && filtersOn ? (
                <View style={s.filterEmpty}>
                  <Text style={s.noMatchesText}>nothing matches all of those filters.</Text>
                  <Button label="clear filters" onPress={() => setFilters(NO_FILTERS)} variant="outline" style={s.emptyBtn} />
                </View>
              ) : null
            }
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY}
            drawDistance={300}
            maxItemsInRecyclePool={20}
            contentContainerStyle={{ ...s.listContent, paddingTop: GAP }}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            ListFooterComponent={
              <View style={s.feedEnd}>
                {hasMore && (
                  <Button
                    label="view more"
                    onPress={viewMore}
                    size="lg"
                    accessibilityLabel={`view more, ${resultFeed.length - pagedFeed.length} more pieces`}
                    style={s.viewMore}
                  />
                )}
                <SiteFooter />
              </View>
            }
          />
        )}
      </View>
      {/* Browsing the magazine: the shop stays one tap away, whatever the depth. */}
      {!submitted && !indexLoading && !catalogUnavailable && <ShopDock scope={screen} wide={isWideWeb} onDepartment={shopDepartment} onShop={shopNow} />}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg, overflow: 'hidden' },



    // Wide web: search + department menu at one end, the wardrobe/profile
    // brand buttons at the other. Raised above the feed so the dropdown
    // draws over the product grid.

    listWrap: { flex: 1 },
    // Browse: the magazine header runs edge to edge, past the grid's gutter.
    fullBleed: { marginHorizontal: -(EDGE - GAP / 2), marginTop: -GAP, marginBottom: 12 },

    // Search: count, then sort + filter chips.
    searchHead: { paddingHorizontal: GAP / 2 + 8, paddingTop: 26, paddingBottom: 18 },
    searchHeadTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
    searchHeadWords: { flexShrink: 1 },
    searchTitle: { marginTop: 6 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderColor: c.line },
    chipLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, color: c.textFaint, textTransform: 'uppercase', marginRight: 2 },
    chipDivider: { width: 1, height: 20, backgroundColor: c.lineStrong, marginHorizontal: 4 },
    filterEmpty: { alignItems: 'center', gap: 12, paddingVertical: 48 },
    listContent: { paddingHorizontal: EDGE - GAP / 2, paddingTop: GAP },
    // After the last tile: "view more", then the site footer edge to edge.
    feedEnd: { marginHorizontal: -(EDGE - GAP / 2), marginTop: 16 },
    viewMore: { alignSelf: 'center', marginBottom: 32 },
    cell: { paddingHorizontal: GAP / 2, paddingBottom: GAP },


    noMatches: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 44, gap: 12 },
    noMatchesText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, textAlign: 'center', lineHeight: 21, maxWidth: 440 },
    emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    emptyBtn: { alignSelf: 'center', marginTop: 6 },

    // While the catalogue downloads: ghosts of the two shop panels and the search band.
    loading: { flex: 1 },
    loadingPanels: { flexDirection: 'row', gap: 4 },
    loadingPanel: { flex: 1 },
    loadingBand: { alignItems: 'center', gap: 16, paddingVertical: 48, paddingHorizontal: 24 },
  });
