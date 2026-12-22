import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { ErrorScreen } from '@/components/ErrorScreen';
import { WordLink, Words } from '@/components/grid/Grid';
import { PieceBrowser } from '@/components/grid/PieceBrowser';
import { JUST_IN, RedHome, type Cover } from '@/components/home/RedHome';
import { Button } from '@/components/ui/Button';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { LandingPage } from '@/components/web/LandingPage';
import { getCatalogProduct, retryCatalog, searchProducts, type Product } from '@/constants/catalog';
import { reportError } from '@/constants/errorReporting';
import { fitFilterActive, fitsProfile, yourSizeFor } from '@/constants/fitFilter';
import { recommendedFeed } from '@/constants/recommend';
import { FILTERS, NO_FILTERS, sortAndFilter, SORTS, type ShopFilters, type ShopSort } from '@/constants/shopping';
import { isWebGateActive } from '@/constants/webGate';
import { useSearch } from '@/contexts/SearchContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus, useCatalogPreviewVersion } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';

const MAX_ITEMS = 400;
/** Items per page of a search before "view more", so the site footer is reachable. */
const PAGE_SIZE = 50;

/**
 * The photo that fills the home page. Its address is written out here so it's
 * on screen with the page; the price comes live from the shop. If the piece
 * leaves the shop, the newest piece on Shroo takes its place.
 */
const COVER = {
  id: 'cur:www.percivalclo.com:16194810446204',
  image: 'https://cdn.shopify.com/s/files/1/1479/8488/files/WaxJacket_Red_PERCIVAL_MENSWEAR14.jpg?v=1796297248',
  alt: 'red wax jacket from Percival',
  title: 'Wax Zip Jacket',
  brand: 'Percival',
};

/** The home page's "just in": the top of the feed, one piece from each shop. */
function justIn(feed: Product[]): Product[] {
  const shops = new Set<string>([COVER.brand]);
  const out: Product[] = [];
  for (const p of feed) {
    if (shops.has(p.brand)) continue;
    shops.add(p.brand);
    out.push(p);
    if (out.length >= JUST_IN) break;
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

  const isWideWeb = useIsWideWeb();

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
  const shownEarly = useRef<Product[]>([]);

  const { feed, failed } = useMemo<{ feed: Product[]; failed: boolean }>(() => {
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
    (item: Product) => {
      router.push({ pathname: '/listing/[id]', params: { id: item.id } });
    },
    [router],
  );
  const saveItem = useCallback(
    (item: Product) => {
      // Save the verified copy when we have one, so the wardrobe records a real
      // price rather than an unchecked placeholder.
      saveToWardrobe(resolve(item));
    },
    [saveToWardrobe, resolve],
  );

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

  // Pages of PAGE_SIZE, then "view more". Back to the first page whenever the
  // feed itself changes (a search, a department) — tracked by key rather than
  // reset in an effect.
  const feedKey = `${submitted ? query : ''}|${descriptors.join(',')}|${sort}|${JSON.stringify(filters)}`;
  const [paging, setPaging] = useState({ key: feedKey, pages: 1 });
  const pages = paging.key === feedKey ? paging.pages : 1;
  const pagedFeed = useMemo(() => resultFeed.slice(0, pages * PAGE_SIZE), [resultFeed, pages]);
  const hasMore = submitted && resultFeed.length > pagedFeed.length;

  // The home page's own search field and trending chips: the same search as
  // the bar's, remembered in the same history.
  const searchFor = useCallback(
    (q: string) => {
      setSearch(q, []);
      record(q, []);
    },
    [setSearch, record],
  );
  const viewMore = useCallback(() => setPaging({ key: feedKey, pages: pages + 1 }), [feedKey, pages]);

  // The home page's new pieces and its big photo, checked with their shops as
  // soon as they're picked so their prices are confirmed ones.
  const freshPicks = useMemo(() => (submitted ? [] : justIn(visibleFeed)), [submitted, visibleFeed]);
  const fresh = useMemo(() => freshPicks.map(resolve), [freshPicks, resolve]);
  // Until the whole catalogue is in, a missing piece only means it hasn't arrived.
  const coverPiece = getCatalogProduct(COVER.id);
  const cover = useMemo<Cover>(() => {
    if (coverPiece) return { ...COVER, price: resolve(coverPiece).price };
    const next = catalogReady ? fresh[0] : undefined;
    return next ? { id: next.id, image: next.images?.[0] ?? next.image, alt: next.title, title: next.title, brand: next.brand, price: next.price } : COVER;
  }, [coverPiece, catalogReady, fresh, resolve]);
  const homeIds = submitted ? '' : [...(coverPiece ? [COVER.id] : []), ...freshPicks.map((p) => p.id)].join(',');
  useEffect(() => {
    if (homeIds) verify(homeIds.split(','));
  }, [homeIds, verify]);
  const fitOf = useCallback((p: Product) => yourSizeFor(p, fit)?.level, [fit]);

  if (!submitted) {
    return (
      <RedHome
        wide={isWideWeb}
        cover={cover}
        fresh={fresh}
        state={catalogUnavailable ? 'failed' : fresh.length ? 'ready' : 'loading'}
        onRetry={retry}
        savedIds={savedIds}
        onOpen={(id) => router.push({ pathname: '/listing/[id]', params: { id } })}
        onSave={saveItem}
        onSearch={searchFor}
      />
    );
  }
  if (catalogUnavailable) {
    return <ErrorScreen variant="offline" title="can’t load the feed" message="shroo couldn’t pull the catalogue just now. check your connection and try again." onRetry={retry} />;
  }

  const nothing = noMatches
    ? { text: 'nothing matched that. try fewer or different words.', label: 'clear search', onPress: clear }
    : fitEmpty
      ? { text: 'nothing in stock right now in your size, among what’s been checked so far.', label: 'change your sizes', onPress: () => router.push('/style') }
      : { text: 'nothing matches all of those filters.', label: 'clear filters', onPress: () => setFilters(NO_FILTERS) };
  const total = `${resultFeed.length.toLocaleString('en-GB')}${feed.length >= MAX_ITEMS ? '+' : ''}`;
  return (
    <PieceBrowser
      title={[query, ...descriptors].join(' ')}
      count={indexLoading ? 'looking…' : `${total} ${resultFeed.length === 1 ? 'piece' : 'pieces'}`}
      choices={[
        { key: 'sort', name: 'sort', options: SORTS.map((o) => ({ key: o.key, label: o.label, on: sort === o.key, onPress: () => setSort(o.key) })) },
        { key: 'filter', name: 'only', many: true, options: FILTERS.map((f) => ({ key: f.key, label: f.label, on: filters[f.key], onPress: () => setFilters((x) => ({ ...x, [f.key]: !x[f.key] })) })) },
      ]}
      items={pagedFeed}
      listKey={`${query}|${descriptors.join(',')}|${sort}|${JSON.stringify(filters)}`}
      resolve={resolve}
      fitOf={fitOf}
      savedIds={savedIds}
      onOpen={openItem}
      onSave={saveItem}
      onSeen={verify}
      note={
        <WordLink role="button" onPress={clear}>
          clear search
        </WordLink>
      }
      empty={
        indexLoading ? (
          <View accessibilityLabel="loading the catalogue" accessibilityRole="progressbar">
            <Words>looking through every shop…</Words>
          </View>
        ) : (
          <View style={{ gap: 20 }}>
            <Words>{nothing.text}</Words>
            <Button label={nothing.label} onPress={nothing.onPress} variant="outline" />
          </View>
        )
      }
      progress={`${pagedFeed.length.toLocaleString('en-GB')} of ${total}`}
      onMore={hasMore ? viewMore : undefined}
    />
  );
}
