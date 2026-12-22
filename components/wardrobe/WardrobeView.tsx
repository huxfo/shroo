import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Col, GUTTER, LINE, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { ProductImage } from '@/components/ProductImage';
import { PHOTO_ASPECT } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { web } from '@/constants/motion';
import { shortSize } from '@/constants/productDetails';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { tidyName, tidyPrice } from '@/constants/tidy';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { describeTotal, formatTotal, sortWardrobe, SUGGESTED_CATEGORIES, UNSORTED, useWardrobe, WARDROBE_SORTS, type WardrobeItem, type WardrobeSort, type WardrobeTotal } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/**
 * A wardrobe laid out as a page of the grid: its photos three to a row down
 * the left, and the same pieces as a ruled list on the right with the total
 * and the one red button that buys them all. Under it, every wardrobe by
 * name. Used for everything you've saved (`/wardrobe`) and for one wardrobe
 * (`/wardrobe/<name>`), so the two read the same.
 */
export function WardrobeView({
  title,
  current,
  items,
  total,
  note,
  onRemove,
  onBuy,
  empty,
}: {
  title: string;
  /** The wardrobe this is, or none for everything saved. */
  current?: string;
  items: WardrobeItem[];
  total: WardrobeTotal;
  /** Under the title: what you can do to the wardrobe itself. */
  note?: ReactNode;
  onRemove: (item: WardrobeItem) => void;
  onBuy: () => void;
  empty: string;
}) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const wide = useIsWideWeb();
  const pick = useSaveToWardrobe();
  const [sort, setSort] = useState<WardrobeSort>('recent');
  const sorted = sortWardrobe(items, sort);
  const shops = new Set(items.map((it) => it.brand)).size;
  const open = (id: string) => router.push({ pathname: '/listing/[id]', params: { id } });

  const sorts = items.length > 1 && (
    <View style={s.sorts} accessibilityRole="radiogroup" accessibilityLabel="sort order">
      {WARDROBE_SORTS.map((o) => (
        <WordLink key={o.key} role="radio" on={sort === o.key} onPress={() => setSort(o.key)} label={`sort by ${o.label}`}>
          {o.label}
        </WordLink>
      ))}
    </View>
  );

  const photos = (
    <View style={s.photos}>
      {rowsOf(sorted, 3).map((row) => (
        <Row key={row[0].id} flush>
          {[0, 1, 2].map((i) => (
            <Col key={i}>
              {row[i] && (
                <Pressable onPress={() => open(row[i].id)} accessibilityRole="link" accessibilityLabel={`${row[i].title}, ${row[i].brand}`}>
                  <ProductImage listing={row[i]} style={s.photo} iconSize={22} />
                </Pressable>
              )}
            </Col>
          ))}
        </Row>
      ))}
    </View>
  );

  const list = (
    <View>
      {sorted.map((it, i) => (
        <View key={it.id} style={[s.item, i === 0 && s.first]}>
          <View style={s.cells}>
            <View style={s.name}>
              <WordLink bold onPress={() => open(it.id)}>
                {tidyName(it.title)}
              </WordLink>
            </View>
            <Words style={s.shop}>{it.brand}</Words>
            <Words style={s.size}>{it.size ? shortSize(it.size) : ''}</Words>
            <Words bold={!!it.price} style={s.price}>
              {it.price ? tidyPrice(it.price) : 'no price yet'}
            </Words>
          </View>
          <View style={s.acts}>
            <WordLink role="button" onPress={() => pick(it)} label={`choose which wardrobes ${it.title} is in`} style={s.act}>
              {it.wardrobes.length > 1 ? `in ${it.wardrobes.length} wardrobes` : 'move'}
            </WordLink>
            <WordLink role="button" onPress={() => onRemove(it)} label={`remove ${it.title}`} style={s.act}>
              remove
            </WordLink>
          </View>
        </View>
      ))}
    </View>
  );

  const buy = (
    <View>
      <View style={s.total}>
        <Words bold>{`${items.length} ${items.length === 1 ? 'piece' : 'pieces'}, ${shops} ${shops === 1 ? 'shop' : 'shops'}`}</Words>
        <Text style={s.sum} accessibilityLabel={describeTotal(total)} numberOfLines={1} adjustsFontSizeToFit>
          {tidyPrice(formatTotal(total))}
        </Text>
      </View>
      <Button label="buy everything" onPress={onBuy} size="lg" full accessibilityLabel={`buy the whole of ${title}, ${describeTotal(total)} total`} accessibilityHint="opens your shopping list, shop by shop" />
    </View>
  );

  return (
    <ScrollView style={s.screen} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={wide ? s.headWide : s.head}>
        <Row>
          <Col span={3}>
            <Display size={TextSize.large} color={Brand.ink} header={1} lines={2} leading={60 / 56}>
              {title}
            </Display>
          </Col>
          {wide && <Col span={3} style={s.sortsCol}>{sorts}</Col>}
        </Row>
        {!!note && (
          <Row>
            <Col>{note}</Col>
          </Row>
        )}
        {!wide && sorts && (
          <Row style={s.sortsPhone}>
            <Col>{sorts}</Col>
          </Row>
        )}
      </View>

      {items.length === 0 ? (
        <Row>
          <Col span={3} rule>
            <Words>{empty}</Words>
            <Button label="start shopping" onPress={() => router.push('/shop/all')} role="link" size="lg" style={s.start} />
          </Col>
          {wide && <Col span={3} rule />}
        </Row>
      ) : wide ? (
        <Row>
          <Col span={3} rule>
            {photos}
          </Col>
          <Col span={3} rule style={s.sides}>
            {list}
            {buy}
          </Col>
        </Row>
      ) : (
        <>
          <Row>
            <Col rule>{photos}</Col>
          </Row>
          <Row style={s.phoneList}>
            <Col rule>
              {list}
              <View style={s.phoneBuy}>{buy}</View>
            </Col>
          </Row>
        </>
      )}

      <WardrobeNames wide={wide} current={current} />
      <SiteFooter />
    </ScrollView>
  );
}

const rowsOf = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

/** Every wardrobe by name, a column each, and the way to start another. */
function WardrobeNames({ wide, current }: { wide: boolean; current?: string }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const { items, categories, itemsIn, categoryExists, addCategory } = useWardrobe();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const commit = (value: string) => {
    if (!value.trim()) return;
    addCategory(value);
    setName('');
    setAdding(false);
  };

  const same = (a?: string, b?: string) => a?.toLowerCase() === b?.toLowerCase();
  const names = [
    { key: 'all', label: 'everything', count: items.length, on: !current, onPress: () => router.navigate('/wardrobe') },
    ...categories
      .filter((cat) => cat !== UNSORTED || itemsIn(cat).length > 0)
      .map((cat) => ({
        key: `w:${cat}`,
        label: cat.toLowerCase(),
        count: itemsIn(cat).length,
        on: same(cat, current),
        onPress: () => (current ? router.setParams({ category: cat }) : router.push({ pathname: '/wardrobe/[category]', params: { category: cat } })),
      })),
  ];
  const cells = [
    ...names.map((n) => (
      <Col key={n.key} rule on={n.on}>
        <WordLink bold on={n.on} onPress={n.onPress} tall={!wide} label={`${n.label}, ${n.count} ${n.count === 1 ? 'piece' : 'pieces'}`}>
          {n.label}
        </WordLink>
        <Words>{n.count ? String(n.count) : 'empty'}</Words>
      </Col>
    )),
    <Col key="new" rule on={adding}>
      <WordLink role="button" bold on={adding} tall={!wide} expanded={adding} onPress={() => setAdding((a) => !a)}>
        {adding ? 'cancel' : 'new wardrobe'}
      </WordLink>
    </Col>,
  ];
  const label = (
    <Col key="label" rule>
      <Words bold header={2}>
        your wardrobes
      </Words>
    </Col>
  );
  const across = wide ? 6 : 2;
  const all = wide ? [label, ...cells] : cells;

  return (
    <View style={[s.names, { marginTop: sectionGap(wide) }]}>
      {!wide && <Row>{label}</Row>}
      {rowsOf(all, across).map((row, i) => (
        <Row key={i}>
          {row}
          {Array.from({ length: across - row.length }, (_, j) => (
            <Col key={`blank${j}`} />
          ))}
        </Row>
      ))}
      {adding && (
        <Row>
          {wide && <Col />}
          <Col span={5}>
            <View style={s.nameLine}>
              <TextInput
                style={[s.nameInput, web({ outlineStyle: 'none' })]}
                value={name}
                onChangeText={setName}
                placeholder="name it, like this winter"
                placeholderTextColor={c.textDim}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => commit(name)}
                accessibilityLabel="new wardrobe name"
              />
              <WordLink role="button" bold on={!!name.trim()} disabled={!name.trim()} onPress={() => commit(name)} label="add wardrobe" tall style={s.nameAdd}>
                add
              </WordLink>
            </View>
            <View style={s.suggestions}>
              {SUGGESTED_CATEGORIES.filter((x) => !categoryExists(x)).map((x) => (
                <WordLink key={x} role="button" onPress={() => commit(x)} label={`add wardrobe ${x}`} style={s.act}>
                  {x.toLowerCase()}
                </WordLink>
              ))}
            </View>
          </Col>
        </Row>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    head: { paddingTop: 30, paddingBottom: 40 },
    headWide: { paddingTop: 40, paddingBottom: 60 },
    sorts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GUTTER },
    sortsCol: { justifyContent: 'flex-end', paddingBottom: 10 },
    sortsPhone: { marginTop: GUTTER },
    start: { marginTop: GUTTER },

    photos: { gap: GUTTER },
    photo: { width: '100%', aspectRatio: PHOTO_ASPECT, backgroundColor: c.bgSunk },

    // The list hangs from the top of the photos and the total stands on their foot.
    sides: { justifyContent: 'space-between', gap: GUTTER * 3 },
    phoneList: { marginTop: GUTTER * 2 },
    phoneBuy: { marginTop: GUTTER * 2 },
    item: { borderTopWidth: 1, borderTopColor: c.text, paddingTop: 10, paddingBottom: 10 },
    first: { borderTopWidth: 0, paddingTop: 0 },
    cells: { flexDirection: 'row', gap: 10 },
    name: { flex: 4, minWidth: 0 },
    shop: { flex: 3, minWidth: 0 },
    size: { flex: 1.4, minWidth: 0 },
    price: { flex: 2, minWidth: 0, textAlign: 'right' },
    acts: { flexDirection: 'row', columnGap: GUTTER },
    act: { paddingVertical: 4 },
    // Wraps, so a long total takes a line of its own on a phone rather than being cut short.
    total: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', columnGap: GUTTER, borderTopWidth: 2, borderTopColor: c.text, paddingTop: 10, paddingBottom: GUTTER },
    sum: { flexShrink: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.large, lineHeight: LINE * 3, color: c.text },

    names: { gap: GUTTER },
    nameLine: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.text },
    nameInput: { flex: 1, minWidth: 0, height: 44, padding: 0, fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.text },
    nameAdd: { alignSelf: 'auto', paddingLeft: GUTTER },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GUTTER, paddingTop: 10 },
  });
