import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BagIcon, EditIcon, MoveIcon, TrashIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { PieceCard } from '@/components/product/PieceCard';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { Sheet } from '@/components/ui/Sheet';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { kindOf, PIECE_KINDS } from '@/constants/pieceKinds';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import {
  describeTotal,
  formatTotal,
  normalizeCategory,
  sortWardrobe,
  UNSORTED,
  useWardrobe,
  WARDROBE_SORTS,
  type WardrobeSort,
} from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/** The page never grows wider than this; past it, the margins do. */
const PAGE_MAX = 1240;

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * One wardrobe, opened: its name, and every piece in
 * it as a card you can open, move to another wardrobe, or take out. Rename
 * and delete sit under the name; the shopping list for just this wardrobe is
 * the red button.
 */
export default function CategoryScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const wide = useIsWideWeb();
  const { category } = useLocalSearchParams<{ category?: string }>();
  const cat = normalizeCategory(category ?? UNSORTED) || UNSORTED;
  const isUnsorted = cat.toLowerCase() === UNSORTED.toLowerCase();

  const { itemsIn, categoryTotal, categoryExists, takeOut, remove, renameCategory, removeCategory } = useWardrobe();
  const openPicker = useSaveToWardrobe();

  const [sheet, setSheet] = useState<'rename' | 'delete' | null>(null);
  // A rename onto a name that's already taken waits here for a yes.
  const [mergeInto, setMergeInto] = useState<string | null>(null);
  const [sort, setSort] = useState<WardrobeSort>('recent');

  const items = itemsIn(cat);
  const sorted = sortWardrobe(items, sort);
  const things = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  const spoken = describeTotal(categoryTotal(cat));

  const pad = wide ? 48 : 20;
  const inner = Math.min(width, PAGE_MAX) - pad * 2;
  const cols = wide ? (inner >= 1080 ? 5 : inner >= 800 ? 4 : 3) : 2;
  const gap = wide ? 22 : 12;
  const cardWidth = Math.floor((inner - gap * (cols - 1)) / cols);

  const closeSheet = () => {
    setSheet(null);
    setMergeInto(null);
  };
  const applyRename = (norm: string) => {
    renameCategory(cat, norm);
    closeSheet();
    router.setParams({ category: norm });
  };
  const doRename = (next: string) => {
    const norm = normalizeCategory(next);
    if (!norm || norm.toLowerCase() === cat.toLowerCase()) return closeSheet();
    if (categoryExists(norm)) setMergeInto(norm);
    else applyRename(norm);
  };
  const doDelete = (withPieces: boolean) => {
    removeCategory(cat, { withPieces });
    closeSheet();
    if (router.canGoBack()) router.back();
    else router.replace('/wardrobe');
  };
  const open = (p: Product) => router.push({ pathname: '/listing/[id]', params: { id: p.id } });
  const openList = () => router.push({ pathname: '/checkout', params: { category: cat } });

  return (
    <SafeAreaView style={s.screen} edges={[]}>
      <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
        <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 48 : 24 }]}>
          <View style={[s.head, wide && s.headWide]}>
            <View style={[s.headWords, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)]}>
              <Pressable onPress={() => router.replace('/wardrobe')} accessibilityRole="link" accessibilityLabel="all your wardrobes" style={s.crumb}>
                {({ hovered }) => (
                  <>
                    <WardrobeIcon size={15} color={Brand.red} weight={2} />
                    <Text style={[s.crumbText, hovered && s.crumbHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      your wardrobes
                    </Text>
                  </>
                )}
              </Pressable>
              <Display size={TextSize.large} color={Brand.red} lines={2} style={s.title}>
                {cat}
              </Display>
              <Text style={s.meta}>
                {things} · {spoken}
              </Text>
              {!isUnsorted && (
                <View style={s.manage}>
                  <Button
                    label="rename"
                    onPress={() => setSheet('rename')}
                    variant="outline"
                    size="sm"
                    icon={(color) => <EditIcon size={15} color={color} weight={2} />}
                    accessibilityLabel={`${cat}, rename wardrobe`}
                  />
                  <Button
                    label="delete"
                    onPress={() => setSheet('delete')}
                    variant="quiet"
                    size="sm"
                    icon={(color) => <TrashIcon size={15} color={color} weight={2} />}
                    accessibilityLabel="delete wardrobe"
                  />
                </View>
              )}
            </View>
            {wide && items.length > 0 && (
              <View style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 140)}>
                <Button
                  label={`buy whole wardrobe · ${formatTotal(categoryTotal(cat))}`}
                  onPress={openList}
                  size="lg"
                  icon={(color) => <BagIcon size={19} color={color} weight={2} />}
                  accessibilityLabel={`buy the whole of ${cat}, ${spoken} total`}
                />
              </View>
            )}
          </View>

          {items.length === 0 ? (
            <View style={[s.empty, enter({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }, Dur.slow, 160)]}>
              <View style={s.emptyMark}>
                <WardrobeIcon size={28} color={Brand.red} />
              </View>
              <Text style={s.emptyText}>{isUnsorted ? 'nothing unsorted right now.' : 'nothing here yet, tap the wardrobe icon on anything you like and tick this one.'}</Text>
              <Button label="find something to save" onPress={() => router.push('/shop/all')} arrow role="link" />
            </View>
          ) : (
            <>
              {/* Everything in it. */}
              <View style={s.section}>
                <View style={[s.sectionHead, wide && s.sectionHeadWide]}>
                  <View>
                    <Kicker>{things}</Kicker>
                    <Display size={TextSize.medium} color={c.text} style={s.sectionTitle}>
                      every piece
                    </Display>
                  </View>
                  <View style={s.sortRow} accessibilityRole="radiogroup" accessibilityLabel="sort order">
                    {WARDROBE_SORTS.map((o) => {
                      const on = sort === o.key;
                      return (
                        <Pressable
                          key={o.key}
                          onPress={() => setSort(o.key)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={`sort by ${o.label}`}
                          style={({ hovered }) => [s.sortChip, transition('background-color, border-color', Dur.fast), hovered && !on && s.sortChipHover, on && s.sortChipOn]}>
                          <Text style={[s.sortText, on && s.sortTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                            {o.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                {/* Grouped under a few plain headings — coats, tops, bottoms, shoes, extras. */}
                {PIECE_KINDS.map(({ key, label }) => {
                  const group = sorted.filter((it) => kindOf(it.title) === key);
                  if (group.length === 0) return null;
                  return (
                    <View key={key} style={s.kind}>
                      <View style={s.kindHead}>
                        <Text style={s.kindLabel} accessibilityRole="header" maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          {label}
                        </Text>
                        <Text style={s.kindCount} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          {group.length}
                        </Text>
                      </View>
                      <View style={[s.grid, { columnGap: gap, rowGap: wide ? 36 : 24 }]}>
                        {group.map((item, i) => (
                          <View key={item.id} style={[{ width: cardWidth }, enter({ opacity: 0, transform: 'translate3d(0, 16px, 0)' }, Dur.slow, stagger(i, 45, 12))]}>
                            <PieceCard item={item} width={cardWidth} saved pending="price not confirmed" onPress={() => open(item)} onToggleSave={() => (isUnsorted ? remove(item.id) : takeOut(item.id, cat, { dropIfLast: true }))} />
                            {/* Laid over the photo beside the hanger — a sibling of the card, not a child. */}
                            <Pressable
                              onPress={() => openPicker(item)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`choose which wardrobes ${item.title} is in`}
                              style={({ hovered, pressed }) => [s.move, transition('transform, background-color', Dur.base, Ease.spring), hovered && s.moveHover, pressed && s.movePressed]}>
                              <MoveIcon size={14} color={Brand.red} weight={2.2} />
                              {/* On a phone the word would crowd the hanger beside it; the icon says it. */}
                              {(wide || item.wardrobes.length > 1) && (
                                <Text style={s.moveText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                                  {item.wardrobes.length > 1 ? `in ${item.wardrobes.length}` : 'wardrobes'}
                                </Text>
                              )}
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>
        <SiteFooter />
      </ScrollView>

      {/* On a phone the shopping list rides along the bottom, in reach of a thumb. */}
      {!wide && items.length > 0 && (
        <SafeAreaView style={s.totalBar} edges={['bottom']}>
          <View style={s.totalBarText}>
            <Text style={s.totalBarCount}>{things}</Text>
            <Text style={s.totalBarAmount}>{spoken}</Text>
          </View>
          <Button
            label="buy whole wardrobe"
            onPress={openList}
            icon={(color) => <BagIcon size={17} color={color} weight={2} />}
            accessibilityLabel={`buy the whole of ${cat}, ${spoken} total`}
          />
        </SafeAreaView>
      )}

      {sheet === 'rename' && !mergeInto && <RenameSheet current={cat} onClose={closeSheet} onSubmit={doRename} />}

      {mergeInto && (
        <Sheet title="merge wardrobes?" note={`“${mergeInto}” already exists. everything here will move into it.`} onClose={closeSheet}>
          <View style={s.choices}>
            <Button label="cancel" onPress={closeSheet} variant="outline" style={s.choice} />
            <Button label="merge" onPress={() => applyRename(mergeInto)} style={s.choice} />
          </View>
        </Sheet>
      )}

      {sheet === 'delete' && (
        <Sheet title="delete this wardrobe?" note={`“${cat}”, you can undo straight after.`} onClose={closeSheet}>
          {items.length > 0 ? (
            // Bought it? Then the pieces can go too, so old wardrobes don't pile up.
            <View style={s.deleteChoices}>
              <Button label="bought it · delete all" onPress={() => doDelete(true)} full icon={(color) => <TrashIcon size={16} color={color} weight={2} />} accessibilityLabel={`bought it: delete ${cat} and the pieces only in it`} />
              <Button label="delete, keep pieces" onPress={() => doDelete(false)} variant="outline" full accessibilityLabel={`delete ${cat}, keep its pieces saved`} />
              <Button label="cancel" onPress={closeSheet} variant="quiet" full />
            </View>
          ) : (
            <View style={s.choices}>
              <Button label="cancel" onPress={closeSheet} variant="outline" style={s.choice} />
              <Button label="delete" onPress={() => doDelete(false)} icon={(color) => <TrashIcon size={16} color={color} weight={2} />} style={s.choice} />
            </View>
          )}
        </Sheet>
      )}

      <WardrobeUndoBar raised={!wide && items.length > 0} />
    </SafeAreaView>
  );
}

function RenameSheet({ current, onSubmit, onClose }: { current: string; onSubmit: (name: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [draft, setDraft] = useState(current);
  const changed = !!draft.trim() && draft.trim().toLowerCase() !== current.toLowerCase();
  return (
    <Sheet title="rename wardrobe" onClose={onClose}>
      <View style={[s.newRow, s.newRowFirst]}>
        <TextInput
          style={s.newInput}
          value={draft}
          onChangeText={setDraft}
          placeholder="wardrobe name"
          placeholderTextColor={c.textFaint}
          returnKeyType="done"
          autoFocus
          autoCapitalize="sentences"
          selectTextOnFocus
          onSubmitEditing={() => changed && onSubmit(draft)}
          accessibilityLabel="new wardrobe name"
        />
        <Button label="save" onPress={() => onSubmit(draft)} disabled={!changed} accessibilityLabel="save name" />
      </View>
    </Sheet>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    page: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingBottom: 72 },

    head: { gap: 20 },
    headWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    headWords: { flexShrink: 1 },
    crumb: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', ...web({ cursor: 'pointer' }) },
    crumbText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: Brand.red, textTransform: 'uppercase' },
    crumbHover: { textDecorationLine: 'underline' },
    title: { marginTop: 10 },
    meta: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text, marginTop: 12 },
    manage: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 16 },

    section: { marginTop: 56 },
    sectionHead: { marginBottom: 24, gap: 16 },
    sectionHeadWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    sectionTitle: { marginTop: 6 },

    sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    sortChip: { height: 38, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    sortChipHover: { borderColor: Brand.red },
    sortChipOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    sortText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    sortTextOn: { fontFamily: Fonts.sansBold, color: Brand.offWhite },

    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    move: {
      position: 'absolute',
      left: 8,
      top: 8,
      height: 34,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: 17,
      backgroundColor: 'rgba(247,243,236,0.94)',
      boxShadow: '0 2px 10px rgba(30,27,24,0.12)',
      ...web({ cursor: 'pointer' }),
    },
    moveHover: { backgroundColor: '#FFFFFF', transform: [{ scale: 1.06 }] },
    movePressed: { transform: [{ scale: 0.94 }] },
    moveText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.5, color: Brand.red, textTransform: 'uppercase' },

    empty: { marginTop: 48, alignItems: 'center', gap: 18, paddingVertical: 56, paddingHorizontal: 28, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong },
    emptyMark: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    emptyText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, textAlign: 'center', lineHeight: 21, maxWidth: 420 },

    totalBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1.5, borderTopColor: Brand.red, backgroundColor: c.bg },
    totalBarText: { flex: 1 },
    totalBarCount: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    totalBarAmount: { fontFamily: Fonts.display, fontSize: TextSize.small, color: c.text, marginTop: 1 },

    deleteChoices: { gap: 8 },
    kind: { marginTop: 8, marginBottom: 36 },
    kindHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingBottom: 12, marginBottom: 18, borderBottomWidth: 1, borderBottomColor: c.line },
    kindLabel: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.7, color: Brand.red, textTransform: 'uppercase' },
    kindCount: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    choices: { flexDirection: 'row', gap: 10, marginTop: 6 },
    choice: { flex: 1, alignSelf: 'auto' },

    catList: { flexGrow: 0, marginHorizontal: -10 },
    catRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 52, paddingHorizontal: 12, borderRadius: 14, ...web({ cursor: 'pointer' }) },
    catRowHover: { backgroundColor: c.accentSoft },
    catName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    catCurrent: { color: c.textFaint },
    catHere: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, color: c.textFaint, textTransform: 'uppercase' },
    catGo: { transform: [{ translateX: 4 }] },

    newRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },
    newRowFirst: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
    newInput: { flex: 1, minWidth: 0, height: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.lineStrong, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
  });
