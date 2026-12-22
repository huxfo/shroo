import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { PageHead, Section } from '@/components/grid/Page';
import { PieceRail } from '@/components/product/PieceRail';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { browseProducts, getRetailer, type Product } from '@/constants/catalog';
import { storeFor } from '@/constants/catalog/live/shopify';
import { openExternal } from '@/constants/links';
import { usePageTitle } from '@/constants/pageTitle';
import { profileFor } from '@/constants/shopProfiles';
import { returnsFor } from '@/constants/shopReturns';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';

const SHOWN = 20;

/** One shop's own page: who they are, where they're from, and their pieces with live prices. */
export function ShopProfilePage({ id }: { id: string }) {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const router = useRouter();
  const store = storeFor(id);
  const retailer = getRetailer(id);
  const profile = profileFor(id);
  const returns = returnsFor(id);
  const loadStatus = useCatalogLoadStatus();
  const { savedIds } = useWardrobe();
  const saveToWardrobe = useSaveToWardrobe();
  const { verify, resolve } = useLiveProducts();

  const pieces = useMemo<Product[]>(
    () => (loadStatus === 'ready' && store ? browseProducts({ limit: 100_000 }).filter((p) => p.storeId === store.retailerId).slice(0, SHOWN) : []),
    [loadStatus, store],
  );
  useEffect(() => {
    if (pieces.length) verify(pieces.map((p) => p.id));
  }, [pieces, verify]);
  const live = useMemo(() => pieces.map(resolve), [pieces, resolve]);

  const open = useCallback((p: Product) => router.push({ pathname: '/listing/[id]', params: { id: p.id } }), [router]);
  const save = useCallback((p: Product) => saveToWardrobe(resolve(p)), [saveToWardrobe, resolve]);
  usePageTitle(store?.brand ?? 'shop not found');

  if (!store) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.scroll}>
        <PageHead title="shop not found" intro="this shop isn’t on shroo right now." />
        <Section>
          <Button label="see all the shops" onPress={() => router.replace('/shops')} role="link" size="lg" full />
        </Section>
        <SiteFooter />
      </ScrollView>
    );
  }

  const facts: [string, ReactNode][] = [
    ['from', <Words key="from">{`${profile.city ?? 'UK'}, ${profile.label ?? 'independent'}`}</Words>],
    ['prices and sizes', <Words key="live">live from the shop</Words>],
    ...(returns
      ? [
          [
            'returns',
            <View key="returns">
              <Words>{returns.line}</Words>
              <WordLink onPress={() => openExternal(returns.source, { label: `${store.brand}’s returns policy` })}>their policy</WordLink>
            </View>,
          ] as [string, ReactNode],
        ]
      : []),
  ];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <PageHead title={store.brand} intro={profile.blurb} />
      <Section
        lead={
          <WordLink onPress={() => router.push('/shops')}>all the shops</WordLink>
        }>
        <View>
          {facts.map(([label, value], i) => (
            <View key={label} style={[s.fact, i > 0 && s.factRule]}>
              <Words bold style={s.half}>
                {label}
              </Words>
              <View style={s.half}>{value}</View>
            </View>
          ))}
        </View>
        {retailer?.home ? (
          <Button label={`visit ${store.brand}`} onPress={() => openExternal(retailer.home, { label: store.brand, track: { kind: 'shop_visit', shop: store.brand } })} variant="outline" size="lg" full role="link" />
        ) : null}
      </Section>
      <View style={{ marginTop: sectionGap(wide) }}>
        {live.length ? (
          <PieceRail title="pieces" items={live} wide={wide} savedIds={savedIds} onOpen={open} onToggleSave={save} />
        ) : (
          <Section title="pieces">
            <Words>{loadStatus === 'failed' ? 'couldn’t load the pieces just now.' : 'loading pieces…'}</Words>
          </Section>
        )}
      </View>
      <SiteFooter />
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    fact: { flexDirection: 'row', gap: 20, paddingBottom: 10 },
    factRule: { borderTopWidth: 1, borderTopColor: c.text, paddingTop: 10 },
    half: { flex: 1, minWidth: 0 },
  });
