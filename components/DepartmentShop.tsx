import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { ErrorScreen } from '@/components/ErrorScreen';
import { WordLink, Words } from '@/components/grid/Grid';
import { PieceBrowser } from '@/components/grid/PieceBrowser';
import { Button } from '@/components/ui/Button';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { browseProducts, retryCatalog, type Product } from '@/constants/catalog';
import { fitFilterActive, fitsProfile, yourSizeFor } from '@/constants/fitFilter';
import { departmentsOf, FILTERS, isKind, kindByKey, kindsFor, NO_FILTERS, sortAndFilter, SORTS, type ShopFilters, type ShopSort } from '@/constants/shopping';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';

const PAGE_SIZE = 50;
const group = (n: number) => n.toLocaleString('en-GB');

type Department = 'women' | 'men' | 'all';

/**
 * The women's / men's shop, and "everything", both together: a page of its
 * own on the same grid as a search (`PieceBrowser`), with the kinds of
 * clothes, the sort and the filters down the side as plain lists.
 *
 * Which page a product is on comes from `departmentsOf` (constants/shopping.ts):
 * what the shop said, else a clear word in its name, else both pages.
 */
export function DepartmentShop({ department }: { department: Department }) {
  const router = useRouter();
  const loadStatus = useCatalogLoadStatus();
  const ready = loadStatus === 'ready';
  const { savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();
  const { verify, resolve } = useLiveProducts();
  const { sizes: fit } = useStylePreferences();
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
      { key: 'all', label: 'everything' },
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

  // Any change of garment / sort / filter starts again from the first page.
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPages(1);
  };
  const fitOf = useCallback((p: Product) => (fitted ? yourSizeFor(p, fit)?.level : null), [fit, fitted]);
  const open = useCallback((p: Product) => router.push({ pathname: '/listing/[id]', params: { id: p.id } }), [router]);
  // Save the verified copy when we have one, so the wardrobe records a real price.
  const save = useCallback((p: Product) => saveToWardrobe(resolve(p)), [saveToWardrobe, resolve]);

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
  const name = department === 'all' ? 'everything' : department;
  return (
    <PieceBrowser
      title={kind ? (department === 'all' ? kind.label : `${department}'s ${kind.label}`) : name}
      count={ready ? `${group(results.length)} ${results.length === 1 ? 'piece' : 'pieces'}` : 'loading…'}
      choices={[
        { key: 'kind', name: 'kind', options: garments.map((g) => ({ key: g.key, label: g.label, on: garment === g.key, onPress: () => change(setGarment)(g.key) })) },
        { key: 'sort', name: 'sort', options: SORTS.map((o) => ({ key: o.key, label: o.label, on: sort === o.key, onPress: () => change(setSort)(o.key) })) },
        { key: 'filter', name: 'only', many: true, options: FILTERS.map((f) => ({ key: f.key, label: f.label, on: filters[f.key], onPress: () => change(setFilters)({ ...filters, [f.key]: !filters[f.key] }) })) },
      ]}
      items={shown}
      listKey={`${garment}|${sort}|${FILTERS.map((f) => (filters[f.key] ? 1 : 0)).join('')}`}
      resolve={resolve}
      fitOf={fitOf}
      savedIds={savedIds}
      onOpen={open}
      onSave={save}
      onSeen={verify}
      note={
        fitted ? (
          <WordLink onPress={() => router.push('/style')} label="hiding pieces sold out in your size. change your sizes">
            hiding pieces sold out in your size, change
          </WordLink>
        ) : null
      }
      empty={
        ready ? (
          <View style={{ gap: 20 }}>
            <Words>nothing here matches all of that.</Words>
            <Button
              label="clear filters"
              onPress={() => {
                setGarment('all');
                setFilters(NO_FILTERS);
                setPages(1);
              }}
              variant="outline"
            />
          </View>
        ) : (
          <View accessibilityRole="progressbar" accessibilityLabel="loading the shop">
            <Words>loading the pieces…</Words>
          </View>
        )
      }
      progress={left > 0 ? `${group(shown.length)} of ${group(results.length)}` : `that’s all ${group(results.length)}`}
      onMore={left > 0 ? () => setPages((p) => p + 1) : undefined}
    />
  );
}
