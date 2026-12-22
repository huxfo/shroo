import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PieceRail } from '@/components/product/PieceRail';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { browseProducts, getRetailer, type Product } from '@/constants/catalog';
import { storeFor } from '@/constants/catalog/live/shopify';
import { openExternal } from '@/constants/links';
import { usePageTitle } from '@/constants/pageTitle';
import { profileFor } from '@/constants/shopProfiles';
import { returnsFor } from '@/constants/shopReturns';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';

const SHOWN = 24;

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
  const pad = wide ? 48 : 20;
  usePageTitle(store?.brand ?? 'shop not found');

  if (!store) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.scroll}>
        <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 56 : 28 }]}>
          <Kicker>the shops</Kicker>
          <Display size={wide ? TextSize.large : TextSize.medium} color={Brand.red}>
            shop not found
          </Display>
          <Text style={s.blurb}>this shop isn’t on shroo right now.</Text>
          <Button label="see all the shops" onPress={() => router.replace('/shops')} arrow role="link" style={s.cta} />
        </View>
        <SiteFooter />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 56 : 28 }]}>
        <Kicker>{`${profile.label ?? 'independent'} · ${profile.city ?? 'UK'}`}</Kicker>
        <Display size={TextSize.large} color={Brand.red} style={s.title}>
          {store.brand}
        </Display>
        <Text style={[s.blurb, wide && s.blurbWide]}>{profile.blurb}</Text>
        <View style={[s.actions, wide && s.actionsWide]}>
          {retailer?.home ? (
            <Button label={`visit ${store.brand}`} onPress={() => openExternal(retailer.home, { label: store.brand, track: { kind: 'shop_visit', shop: store.brand } })} variant="outline" arrow role="link" />
          ) : null}
          <Button label="all the shops" onPress={() => router.push('/shops')} variant="outline" role="link" />
        </View>
        <Text style={s.note}>prices and sizes come live from {store.brand}. you buy on their own site.</Text>
        {returns ? (
          <Text style={s.note}>
            returns: {returns.line}.{' '}
            <Text style={s.link} accessibilityRole="link" onPress={() => openExternal(returns.source, { label: `${store.brand}’s returns policy` })}>
              their policy
            </Text>
          </Text>
        ) : null}
      </View>
      {live.length ? (
        <View style={{ paddingBottom: wide ? 72 : 44 }}>
          <PieceRail kicker={`from ${store.brand}`} title="pieces" items={live} wide={wide} pad={pad} savedIds={savedIds} onOpen={open} onToggleSave={save} />
        </View>
      ) : (
        <Text style={[s.note, { paddingHorizontal: pad }]}>{loadStatus === 'failed' ? 'couldn’t load the pieces just now.' : 'loading pieces…'}</Text>
      )}
      <SiteFooter />
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 1240, alignSelf: 'center', paddingBottom: 36 },
    title: { marginTop: 6 },
    blurb: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.text, marginTop: 14, maxWidth: 640 },
    blurbWide: { fontSize: TextSize.small, lineHeight: 21 },
    actions: { gap: 10, marginTop: 22 },
    actionsWide: { flexDirection: 'row' },
    cta: { marginTop: 22, alignSelf: 'flex-start' },
    note: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 18 },
    link: { textDecorationLine: 'underline' },
  });
