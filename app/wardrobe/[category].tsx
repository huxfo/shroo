import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArrowIcon, BagIcon, EditIcon, MoveIcon, TrashIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { PieceCard } from '@/components/product/PieceCard';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { Sheet } from '@/components/ui/Sheet';
import { OutfitModel } from '@/components/wardrobe/OutfitModel';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import {
  describeTotal,
  formatTotal,
  normalizeCategory,
  sortWardrobe,
  UNSORTED,
  useWardrobe,
  WARDROBE_SORTS,
  type WardrobeItem,
  type WardrobeSort,
} from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/** The page never grows wider than this; past it, the margins do. */
const PAGE_MAX = 1240;

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * One wardrobe, opened: its name, the model wearing it, and every piece in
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

  const { itemsIn, categoryTotal, allCategories, categoryExists, move, remove, renameCategory, removeCategory } = useWardrobe();

  const [sheet, setSheet] = useState<'move' | 'rename' | 'delete' | null>(null);
  const [moveTarget, setMoveTarget] = useState<WardrobeItem | null>(null);
  // A rename onto a name that's already taken waits here for a yes.
  const [mergeInto, setMergeInto] = useState<string | null>(null);
  const [sort, setSort] = useState<WardrobeSort>('recent');

  const items = itemsIn(cat);
  const sorted = sortWardrobe(items, sort);
  const things = `${items.length} ${items.length === 1 ? 'thing' : 'things'}`;
  const spoken = describeTotal(categoryTotal(cat));

  const pad = wide ? 48 : 20;
  const inner = Math.min(width, PAGE_MAX) - pad * 2;
  const cols = wide ? (inner >= 1080 ? 5 : inner >= 800 ? 4 : 3) : 2;
  const gap = wide ? 22 : 12;
  const cardWidth = Math.floor((inner - gap * (cols - 1)) / cols);

  const closeSheet = () => {
    setSheet(null);
    setMoveTarget(null);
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
  const doDelete = () => {
    removeCategory(cat);
    closeSheet();
    if (router.canGoBack()) router.back();
    else router.replace('/wardrobe');
  };
  const doMove = (target: string) => {
    if (moveTarget) move(moveTarget.id, target);
    closeSheet();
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
              <Display size={wide ? 88 : 46} color={Brand.red} lines={2} style={s.title}>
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
                  label={`shopping list · ${formatTotal(categoryTotal(cat))}`}
                  onPress={openList}
                  size="lg"
                  icon={(color) => <BagIcon size={19} color={color} weight={2} />}
                  accessibilityLabel={`shopping list for ${cat}, ${spoken} total`}
                />
              </View>
            )}
          </View>

          {items.length === 0 ? (
            <View style={[s.empty, enter({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }, Dur.slow, 160)]}>
              <View style={s.emptyMark}>
                <WardrobeIcon size={28} color={Brand.red} />
              </View>
              <Text style={s.emptyText}>{isUnsorted ? 'nothing unsorted right now.' : 'nothing here yet — move things in from another wardrobe.'}</Text>
              <Button label="find something to save" onPress={() => router.push('/shop/all')} arrow role="link" />
            </View>
          ) : (
            <>
              {/* The model, wearing this wardrobe. */}
              <Reveal style={s.section}>
                <View style={s.sectionHead}>
                  <View>
                    <Kicker>the fitting room</Kicker>
                    <Display size={wide ? 42 : 28} color={c.text} style={s.sectionTitle}>
                      try it on
                    </Display>
                  </View>
                </View>
                <OutfitModel items={items} wide={wide} width={inner} priceNote="prices from when you saved each piece" onOpen={open} />
              </Reveal>

              {/* Everything in it. */}
              <View style={s.section}>
                <View style={[s.sectionHead, wide && s.sectionHeadWide]}>
                  <View>
                    <Kicker>{things}</Kicker>
                    <Display size={wide ? 42 : 28} color={c.text} style={s.sectionTitle}>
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
                <View style={[s.grid, { columnGap: gap, rowGap: wide ? 36 : 24 }]}>
                  {sorted.map((item, i) => (
                    <View key={item.id} style={[{ width: cardWidth }, enter({ opacity: 0, transform: 'translate3d(0, 16px, 0)' }, Dur.slow, stagger(i, 45, 12))]}>
                      <PieceCard item={item} width={cardWidth} saved pending="price not confirmed" onPress={() => open(item)} onToggleSave={() => remove(item.id)} />
                      {/* Laid over the photo beside the hanger — a sibling of the card, not a child. */}
                      <Pressable
                        onPress={() => {
                          setMoveTarget(item);
                          setSheet('move');
                        }}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`move ${item.title} to another wardrobe`}
                        style={({ hovered, pressed }) => [s.move, transition('transform, background-color', Dur.base, Ease.spring), hovered && s.moveHover, pressed && s.movePressed]}>
                        <MoveIcon size={14} color={Brand.red} weight={2.2} />
                        <Text style={s.moveText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
                          move
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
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
            label="shopping list"
            onPress={openList}
            icon={(color) => <BagIcon size={17} color={color} weight={2} />}
            accessibilityLabel={`shopping list for ${cat}, ${spoken} total`}
          />
        </SafeAreaView>
      )}

      {sheet === 'move' && moveTarget && <MoveSheet item={moveTarget} current={cat} targets={allCategories} onMove={doMove} onClose={closeSheet} />}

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
        <Sheet
          title="delete this wardrobe?"
          note={
            items.length
              ? `“${cat}” will be removed and its ${items.length} ${items.length === 1 ? 'item' : 'items'} move to Unsorted. you can undo straight after.`
              : `“${cat}” will be removed. you can undo straight after.`
          }
          onClose={closeSheet}>
          <View style={s.choices}>
            <Button label="cancel" onPress={closeSheet} variant="outline" style={s.choice} />
            <Button label="delete" onPress={doDelete} icon={(color) => <TrashIcon size={16} color={color} weight={2} />} style={s.choice} />
          </View>
        </Sheet>
      )}

      <WardrobeUndoBar raised={!wide && items.length > 0} />
    </SafeAreaView>
  );
}

function MoveSheet({
  item,
  current,
  targets,
  onMove,
  onClose,
}: {
  item: WardrobeItem;
  current: string;
  targets: string[];
  onMove: (t: string) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [draft, setDraft] = useState('');
  const isHere = (x: string) => x.toLowerCase() === current.toLowerCase();
  return (
    <Sheet title="move to another wardrobe" note={item.title} onClose={onClose}>
      <ScrollView style={s.catList}>
        {targets.map((x) => (
          <Pressable
            key={x}
            onPress={() => onMove(x)}
            disabled={isHere(x)}
            accessibilityRole="button"
            accessibilityState={{ disabled: isHere(x) }}
            accessibilityLabel={isHere(x) ? `${x}, current wardrobe` : `move to ${x}`}
            style={({ hovered }) => [s.catRow, transition('background-color', Dur.fast), hovered && !isHere(x) && s.catRowHover]}>
            {({ hovered }) => (
              <>
                <Text style={[s.catName, isHere(x) && s.catCurrent]} numberOfLines={1}>
                  {x.toLowerCase()}
                  {x === UNSORTED ? '  ·  no wardrobe' : ''}
                </Text>
                {isHere(x) ? (
                  <Text style={s.catHere} importantForAccessibility="no">
                    here
                  </Text>
                ) : (
                  <View style={[transition('transform', Dur.base, Ease.out), hovered && s.catGo]}>
                    <ArrowIcon size={16} color={Brand.red} weight={2.2} />
                  </View>
                )}
              </>
            )}
          </Pressable>
        ))}
      </ScrollView>

      <View style={s.newRow}>
        <TextInput
          style={s.newInput}
          value={draft}
          onChangeText={setDraft}
          placeholder="new wardrobe…"
          placeholderTextColor={c.textFaint}
          returnKeyType="done"
          autoCapitalize="sentences"
          onSubmitEditing={() => draft.trim() && onMove(draft.trim())}
          accessibilityLabel="new wardrobe name"
        />
        <Button label="create & move" onPress={() => onMove(draft.trim())} disabled={!draft.trim()} accessibilityLabel="create wardrobe and move item" />
      </View>
    </Sheet>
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
    crumbText: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2.4, color: Brand.red, textTransform: 'uppercase' },
    crumbHover: { textDecorationLine: 'underline' },
    title: { marginTop: 10 },
    meta: { fontFamily: Fonts.sansSemi, fontSize: 15, color: c.text, marginTop: 12 },
    manage: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 16 },

    section: { marginTop: 56 },
    sectionHead: { marginBottom: 24, gap: 16 },
    sectionHeadWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    sectionTitle: { marginTop: 6 },

    sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    sortChip: { height: 38, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    sortChipHover: { borderColor: Brand.red },
    sortChipOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    sortText: { fontFamily: Fonts.sansSemi, fontSize: 13, color: c.text },
    sortTextOn: { color: Brand.offWhite },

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
    moveText: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.3, color: Brand.red, textTransform: 'uppercase' },

    empty: { marginTop: 48, alignItems: 'center', gap: 18, paddingVertical: 56, paddingHorizontal: 28, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong },
    emptyMark: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    emptyText: { fontFamily: Fonts.sansMedium, fontSize: 15.5, color: c.textDim, textAlign: 'center', lineHeight: 23, maxWidth: 420 },

    totalBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1.5, borderTopColor: Brand.red, backgroundColor: c.bg },
    totalBarText: { flex: 1 },
    totalBarCount: { fontFamily: Fonts.sansMedium, fontSize: 12, color: c.textDim },
    totalBarAmount: { fontFamily: Fonts.display, fontSize: 18, color: c.text, marginTop: 1 },

    choices: { flexDirection: 'row', gap: 10, marginTop: 6 },
    choice: { flex: 1, alignSelf: 'auto' },

    catList: { flexGrow: 0, marginHorizontal: -10 },
    catRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 52, paddingHorizontal: 12, borderRadius: 14, ...web({ cursor: 'pointer' }) },
    catRowHover: { backgroundColor: c.accentSoft },
    catName: { flex: 1, fontFamily: Fonts.sansSemi, fontSize: 15, color: c.text },
    catCurrent: { color: c.textFaint },
    catHere: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.4, color: c.textFaint, textTransform: 'uppercase' },
    catGo: { transform: [{ translateX: 4 }] },

    newRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },
    newRowFirst: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
    newInput: { flex: 1, minWidth: 0, height: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.lineStrong, fontFamily: Fonts.sansMedium, fontSize: 15, color: c.text },
  });
