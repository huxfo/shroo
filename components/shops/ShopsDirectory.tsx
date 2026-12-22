import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Col, LINE, Row, WordLink, Words } from '@/components/grid/Grid';
import { PageHead, Section, Sections } from '@/components/grid/Page';
import { SiteFooter } from '@/components/SiteFooter';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { profileFor } from '@/constants/shopProfiles';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

type Shop = { id: string; name: string; city?: string; blurb: string };

/**
 * Every shop on Shroo, Manchester first, set like a timetable: the name, what
 * it is, where it is, a thin rule between one and the next.
 */
export function ShopsDirectory() {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const router = useRouter();
  const shops: Shop[] = SHOPIFY_STORES.map((st) => ({ id: st.retailerId, name: st.brand, ...profileFor(st.retailerId) }));
  const groups = [
    { title: 'from Manchester', items: shops.filter((x) => x.city === 'Manchester') },
    { title: 'from around the UK', items: shops.filter((x) => x.city !== 'Manchester') },
  ].filter((g) => g.items.length);
  const name = (shop: Shop) => (
    <WordLink bold onPress={() => router.push({ pathname: '/shops/[id]', params: { id: shop.id } })} label={`${shop.name}${shop.city ? `, ${shop.city}` : ''}`}>
      {shop.name}
    </WordLink>
  );
  const heading = (title: string) => (
    <Words bold header={2}>
      {title}
    </Words>
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <PageHead title="who’s on shroo" intro={`${shops.length} independent UK shops, Manchester first. tap one to see its pieces, then buy straight from the shop.`} />
      <Sections>
        {groups.map((g) => (
          <View key={g.title}>
            {!wide && (
              <Row style={s.phoneHead}>
                <Col rule>{heading(g.title)}</Col>
              </Row>
            )}
            {g.items.map((shop, i) =>
              wide ? (
                <Row key={shop.id}>
                  <Col rule={i === 0}>{i === 0 && heading(g.title)}</Col>
                  <Col span={2} rule={i ? 'thin' : true} style={s.line}>
                    {name(shop)}
                  </Col>
                  <Col span={2} rule={i ? 'thin' : true} style={s.line}>
                    <Words>{shop.blurb}</Words>
                  </Col>
                  <Col rule={i ? 'thin' : true} style={s.line}>
                    <Words>{shop.city ?? 'UK'}</Words>
                  </Col>
                </Row>
              ) : (
                <Row key={shop.id}>
                  <Col rule="thin" style={s.line}>
                    <View style={s.phoneName}>
                      {name(shop)}
                      <Words>{shop.city ?? 'UK'}</Words>
                    </View>
                    <Words>{shop.blurb}</Words>
                  </Col>
                </Row>
              ),
            )}
          </View>
        ))}
        <Section title="run a shop?">
          <View>
            <Words>independent UK clothing shops can be on shroo. there’s no charge to be listed.</Words>
            <WordLink bold onPress={() => router.push('/list-your-shop')}>
              list your shop
            </WordLink>
          </View>
        </Section>
      </Sections>
      <SiteFooter />
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    line: { paddingBottom: LINE },
    phoneHead: { marginBottom: LINE },
    phoneName: { flexDirection: 'row', justifyContent: 'space-between', gap: LINE },
  });
