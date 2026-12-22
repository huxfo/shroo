import { FlashList } from '@shopify/flash-list';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Col, GUTTER, LINE, Row, WordLink, Words } from '@/components/grid/Grid';
import { CAPTION_H, PHOTO_ASPECT, ROW_GAP, SearchTile } from '@/components/SearchTile';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import type { Product } from '@/constants/catalog';
import type { YourSizeLevel } from '@/constants/fit/yourSize';
import { Brand, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

const VIEWABILITY = { itemVisiblePercentThreshold: 20, minimumViewTime: 200 };
/** From this window width there are five columns of pieces beside the lists; below it, three. */
const FIVE_ACROSS = 1180;

/** A list of choices down the side of a page of pieces. */
export type Choices = {
  key: string;
  /** What it narrows, for screen readers and for the word a phone folds it into. */
  name: string;
  /** Any number can be on (a filter), rather than one of them (a sort). */
  many?: boolean;
  options: { key: string; label: string; on: boolean; onPress: () => void }[];
};

/** Two rows of the grid. */
type Band<T> = { key: string; items: T[]; large: 'left' | 'right' | null };

/**
 * Deals pieces out two rows of the grid at a time. Every other band shows one
 * piece large, across two columns and both rows, on the left and then on the
 * right, so a long page has a rhythm to it. A phone shows one full width and
 * then rows of two.
 */
export function bandsOf<T extends { id: string }>(items: T[], across: number): Band<T>[] {
  const out: Band<T>[] = [];
  let i = 0;
  for (let n = 0; i < items.length; n += 1) {
    const turn = n % 4;
    const big = across > 2 ? 1 + 2 * (across - 2) : 5;
    // A large piece needs its whole band around it; the last few pieces go in plain rows.
    const large = turn % 2 === 0 && items.length - i >= big ? (turn === 0 ? 'left' : 'right') : null;
    const take = large ? big : across * 2;
    const part = items.slice(i, i + take);
    out.push({ key: part[0].id, items: part, large });
    i += take;
  }
  return out;
}

/**
 * A page of pieces: women, men, everything, a search. Its name, how many
 * there are, the ways to narrow it down the first column as plain lists of
 * words, and the pieces across the rest of the grid.
 *
 * The lists hang from the page's header row and run down beside the first
 * pieces, whose own first column is left empty for them. On a phone each list
 * folds into one word, the choice you're on, and opens in place.
 */
export function PieceBrowser({
  title,
  count,
  choices,
  items,
  listKey,
  resolve,
  fitOf,
  savedIds,
  onOpen,
  onSave,
  onSeen,
  note,
  empty,
  progress,
  onMore,
}: {
  title: string;
  count: string;
  choices: Choices[];
  items: Product[];
  /** Changes when what's being looked at does, so the page starts again from its top. */
  listKey: string;
  resolve: (p: Product) => Product;
  fitOf?: (p: Product) => YourSizeLevel | null | undefined;
  savedIds: ReadonlySet<string>;
  onOpen: (p: Product) => void;
  onSave: (p: Product) => void;
  /** These have come into view. */
  onSeen: (ids: string[]) => void;
  /** Something to say under the title. */
  note?: ReactNode;
  empty: ReactNode;
  /** "240 of 1,302", under the last piece. */
  progress?: string;
  onMore?: () => void;
}) {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const { width } = useWindowDimensions();
  const across = !wide ? 2 : width >= FIVE_ACROSS ? 5 : 3;
  const bands = useMemo(() => bandsOf(items, across), [items, across]);
  const [listsH, setListsH] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const firstIds = useMemo(() => bands.slice(0, 2).flatMap((b) => b.items.map((p) => p.id)).join(','), [bands]);
  useEffect(() => {
    if (firstIds) onSeen(firstIds.split(','));
  }, [firstIds, onSeen]);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item?: Band<Product>; isViewable: boolean }[] }) => {
      const ids = viewableItems.flatMap((v) => (v.isViewable && v.item ? v.item.items.map((p) => p.id) : []));
      if (ids.length) onSeen(ids);
    },
    [onSeen],
  );

  const renderItem = useCallback(
    ({ item: band }: { item: Band<Product> }) => {
      const tile = (p: Product | undefined, large = false) => {
        if (!p) return null;
        const live = resolve(p);
        return <SearchTile item={live} large={large} fit={fitOf?.(live)} saved={savedIds.has(p.id)} onPress={() => onOpen(p)} onToggleSave={() => onSave(p)} />;
      };
      const rowsOf = (list: Product[], cols: number) => (
        <View style={s.rows}>
          {Array.from({ length: Math.ceil(list.length / cols) }, (_, r) => (
            <Row key={list[r * cols].id} flush>
              {Array.from({ length: cols }, (_, i) => (
                <Col key={list[r * cols + i]?.id ?? i}>{tile(list[r * cols + i])}</Col>
              ))}
            </Row>
          ))}
        </View>
      );
      if (!wide) {
        const [first, ...rest] = band.items;
        return (
          <View style={[s.band, s.rows]}>
            {band.large ? (
              <>
                <Row>
                  <Col>{tile(first)}</Col>
                </Row>
                <View style={s.phoneRows}>{rowsOf(rest, 2)}</View>
              </>
            ) : (
              <View style={s.phoneRows}>{rowsOf(band.items, 2)}</View>
            )}
          </View>
        );
      }
      // The large piece leads its band when it's on the left and closes it on the right.
      const bigOne = band.large === 'left' ? band.items[0] : band.items[band.items.length - 1];
      const others = band.large === 'left' ? band.items.slice(1) : band.items.slice(0, -1);
      const large = (
        <Col key="large" span={2}>
          {tile(bigOne, true)}
        </Col>
      );
      return (
        <Row style={s.band}>
          <Col />
          {band.large === 'left' && large}
          <Col key="rest" span={band.large ? across - 2 : across}>
            {rowsOf(band.large ? others : band.items, band.large ? across - 2 : across)}
          </Col>
          {band.large === 'right' && large}
        </Row>
      );
    },
    [wide, across, resolve, fitOf, savedIds, onOpen, onSave, s],
  );

  const list = (group: Choices, tall: boolean) => (
    <View key={group.key} accessibilityRole={group.many ? undefined : 'radiogroup'} accessibilityLabel={group.name}>
      {group.options.map((o) => (
        <WordLink
          key={o.key}
          role={group.many ? 'checkbox' : 'radio'}
          on={o.on}
          tall={tall}
          onPress={() => {
            if (!group.many) setOpen(null);
            o.onPress();
          }}>
          {o.label}
        </WordLink>
      ))}
    </View>
  );
  const opened = choices.find((g) => g.key === open);
  const chosen = (g: Choices) => {
    const on = g.options.filter((o) => o.on);
    return g.many ? (on.length ? `${g.name} ${on.length}` : g.name) : (on[0]?.label ?? g.name);
  };

  const header = (
    <View style={[s.header, wide && s.headerWide]}>
      <Row>
        <Col span={5}>
          <Display size={TextSize.large} color={Brand.ink} header={1} lines={2} leading={60 / 56}>
            {title}
          </Display>
          {!wide && <Words bold>{count}</Words>}
          {note}
        </Col>
        {wide && (
          <Col style={s.count}>
            <Words bold>{count}</Words>
          </Col>
        )}
      </Row>
      {wide ? (
        <Row style={s.hang}>
          {/* No height of its own, so the pieces start level with it. */}
          <Col style={s.lists}>
            <View style={s.groups} onLayout={(e) => setListsH(e.nativeEvent.layout.height)}>
              {choices.map((g) => (
                <Row key={g.key} flush>
                  <Col rule>{list(g, false)}</Col>
                </Row>
              ))}
            </View>
          </Col>
          <Col span={across} rule />
        </Row>
      ) : (
        <View style={s.hang}>
          <Row>
            {choices.map((g) => (
              <Col key={g.key} rule on={open === g.key} style={s.fold}>
                <WordLink role="button" bold on={open === g.key} expanded={open === g.key} label={`${g.name}: ${chosen(g)}`} onPress={() => setOpen(open === g.key ? null : g.key)} tall>
                  {chosen(g)}
                </WordLink>
              </Col>
            ))}
          </Row>
          {opened && (
            <Row>
              <Col rule="thin">{list(opened, true)}</Col>
            </Row>
          )}
          <Row>
            <Col rule />
          </Row>
        </View>
      )}
    </View>
  );

  // Few pieces beside long lists: make room, so the footer doesn't run into them.
  const cell = (width - GUTTER * 2 - GUTTER * across) / (across + 1);
  const rowH = cell / PHOTO_ASPECT + CAPTION_H + ROW_GAP;
  const piecesH = bands.reduce((h, b) => h + rowH * (b.large ? 2 : Math.ceil(b.items.length / across)), 0);
  const spare = wide ? Math.max(0, listsH - piecesH) : 0;

  return (
    <View style={s.screen}>
      <FlashList
        key={`${across}|${listKey}`}
        data={bands}
        renderItem={renderItem}
        keyExtractor={(b) => b.key}
        getItemType={(b) => b.large ?? 'plain'}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        drawDistance={600}
        extraData={savedIds}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={s.above}
        ListEmptyComponent={
          <Row>
            {wide && <Col />}
            <Col span={across}>{empty}</Col>
          </Row>
        }
        ListFooterComponent={
          <View style={{ paddingTop: spare }}>
            {items.length > 0 && (
              <Row>
                {wide && <Col />}
                <Col span={across} rule>
                  {!!progress && <Words>{progress}</Words>}
                  {onMore && <Button label="view more" onPress={onMore} variant="outline" size="lg" full style={s.more} />}
                </Col>
              </Row>
            )}
            <SiteFooter />
          </View>
        }
      />
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    header: { paddingTop: 30, paddingBottom: 10 },
    headerWide: { paddingTop: 40 },
    above: { zIndex: 1 },
    count: { justifyContent: 'flex-end', paddingBottom: 10 },
    hang: { marginTop: 40 },
    lists: { height: 0, overflow: 'visible' },
    groups: { gap: LINE * 2 },
    fold: { paddingTop: 0 },
    band: { paddingBottom: ROW_GAP },
    rows: { gap: ROW_GAP },
    phoneRows: { paddingHorizontal: GUTTER },
    more: { marginTop: LINE },
  });
