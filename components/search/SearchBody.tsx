import { useRouter } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ArrowIcon, BagIcon, ChevronIcon, ClockIcon, CloseIcon, GridIcon, PlusIcon, SearchIcon, TuneIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import { Button } from '@/components/ui/Button';
import { listRetailers, searchProducts, type Product } from '@/constants/catalog';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { KINDS, TRENDING_SEARCHES } from '@/constants/shopping';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useSearch } from '@/contexts/SearchContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { headingLevel } from '@/constants/a11y';

/**
 * Search, start to finish — the big field and everything under it. Shared by
 * the panel that drops from the top bar (`SearchOverlay`) and the `/search`
 * page.
 *
 * Before you type it offers ways in: what you searched last, what's trending,
 * and straight jumps to the shop sections. As you type it answers at once —
 * the sections and shops that match, and the first few pieces themselves —
 * so most searches end in one click rather than a results page. Enter (or
 * "search") runs the full search across every shop.
 *
 * The instant pieces show no prices: a price only ever appears once its shop
 * has confirmed it, which happens on the results and product pages.
 */
export function SearchBody({
  wide,
  onClose,
  onRan,
  showDetails = false,
}: {
  wide: boolean;
  /** Leave search without running one (the ✕, Escape, or following a link). */
  onClose: () => void;
  /** A search was run — the caller shows the results. */
  onRan: () => void;
  /** Offer "add a detail" tags under the field (the full `/search` page). */
  showDetails?: boolean;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const { query, descriptors, setSearch } = useSearch();
  const { entries: recent, record, clear: clearRecent } = useSearchHistory();
  const ready = useCatalogLoadStatus() === 'ready';

  const [draft, setDraft] = useState(query);
  const [tags, setTags] = useState<string[]>(descriptors);
  const [tagDraft, setTagDraft] = useState('');
  const hint = useCyclingHint(TRENDING_SEARCHES, draft.length === 0);

  const run = (q: string, withTags: string[] = []) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setSearch(trimmed, withTags);
    record(trimmed, withTags);
    onRan();
  };
  const addTag = () => {
    const t = tagDraft.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagDraft('');
  };

  // Answers for what's typed so far. The pieces come from a scan of the whole
  // catalogue, so they follow the typing a beat behind rather than holding
  // each keystroke up.
  const typed = draft.trim().toLowerCase();
  const deferred = useDeferredValue(typed);
  const sections = useMemo(() => {
    if (typed.length < 2) return [];
    const out: { key: string; label: string; department: 'women' | 'men'; kind: string }[] = [];
    for (const k of KINDS) {
      if (!(k.label.includes(typed) || k.test(typed))) continue;
      for (const d of k.departments) out.push({ key: `${d}-${k.key}`, label: `${d}’s ${k.label}`, department: d, kind: k.key });
    }
    return out.slice(0, 4);
  }, [typed]);
  const shops = useMemo(
    () => (typed.length < 2 ? [] : listRetailers().filter((r) => r.name.toLowerCase().includes(typed)).slice(0, 4)),
    [typed],
  );
  const pieces = useMemo<Product[]>(
    () => (ready && deferred.length >= 2 ? searchProducts(deferred, { limit: 6 }) : []),
    [ready, deferred],
  );
  const retailerCount = useMemo(() => listRetailers().length, []);
  const typing = typed.length >= 2;

  const go = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <View style={s.body}>
      <View style={[s.fieldRow, wide && s.fieldRowWide]}>
        <SearchIcon size={wide ? 38 : 28} color={Brand.red} />
        <TextInput
          style={[s.input, wide && s.inputWide]}
          value={draft}
          onChangeText={setDraft}
          placeholder={hint}
          placeholderTextColor={c.textFaint}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => run(draft, tags)}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Escape') onClose();
          }}
          accessibilityLabel="what are you looking for"
        />
        {draft.length > 0 && (
          <Pressable
            style={({ hovered }) => [s.clear, hovered && s.clearHover]}
            hitSlop={8}
            onPress={() => setDraft('')}
            accessibilityRole="button"
            accessibilityLabel="clear the search field">
            <Text style={s.clearText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              clear
            </Text>
          </Pressable>
        )}
        <Pressable
          style={({ hovered }) => [s.close, hovered && s.closeHover]}
          hitSlop={8}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="close search">
          <CloseIcon size={20} color={c.text} weight={2.2} />
        </Pressable>
      </View>
      {/* The red rule draws itself in under the field as the panel opens. */}
      <View style={s.rule} />

      {showDetails && (
        <View style={s.details}>
          <View style={s.tagRow}>
            <TextInput
              style={s.tagInput}
              value={tagDraft}
              onChangeText={setTagDraft}
              placeholder="add a detail, like cropped, size m, linen"
              placeholderTextColor={c.textFaint}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={addTag}
              accessibilityLabel="add a detail to narrow the search"
            />
            <Pressable style={s.tagAdd} onPress={addTag} accessibilityRole="button" accessibilityLabel="add detail">
              <PlusIcon size={20} color={c.onPrimary} weight={2.4} />
            </Pressable>
          </View>
          {tags.length > 0 && (
            <View style={s.chips}>
              {tags.map((t) => (
                <Pressable
                  key={t}
                  style={({ hovered }) => [s.tag, hovered && s.tagHover]}
                  onPress={() => setTags(tags.filter((x) => x !== t))}
                  accessibilityRole="button"
                  accessibilityLabel={`remove detail ${t}`}>
                  <Text style={s.tagText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {t}
                  </Text>
                  <CloseIcon size={13} color={Brand.red} weight={2.4} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {typing ? (
          <View style={[s.columns, wide && s.columnsWide]} key="typing">
            <View style={[s.column, wide && s.columnWide, wide && s.columnNarrow]}>
              <Row
                icon={(color) => <SearchIcon size={18} color={color} weight={2.2} />}
                label={`search every shop for “${draft.trim()}”`}
                strong
                onPress={() => run(draft, tags)}
                accessibilityLabel={`search every shop for ${draft.trim()}`}
              />
              {sections.length > 0 && <Heading>sections</Heading>}
              {sections.map((sec) => (
                <Row
                  key={sec.key}
                  icon={(color) => <GridIcon size={18} color={color} />}
                  label={sec.label}
                  onPress={go(() => router.push({ pathname: sec.department === 'women' ? '/shop/women' : '/shop/men', params: { kind: sec.kind } }))}
                />
              ))}
              {shops.length > 0 && <Heading>shops</Heading>}
              {shops.map((r) => (
                <Row key={r.id} icon={(color) => <BagIcon size={18} color={color} />} label={r.name.toLowerCase()} onPress={() => run(r.name)} accessibilityLabel={`everything from ${r.name}`} />
              ))}
            </View>
            <View style={[s.column, wide && s.columnWide]}>
              <Heading>{pieces.length > 0 ? 'pieces' : ready ? 'no pieces match that yet, try fewer words' : 'loading the shops…'}</Heading>
              <View style={s.pieces}>
                {pieces.map((p, i) => (
                  <Pressable
                    key={p.id}
                    style={({ hovered }) => [s.piece, wide && s.pieceWide, enter({ opacity: 0, transform: 'translateY(8px)' }, Dur.base, stagger(i, 35)), hovered && s.pieceHover]}
                    onPress={go(() => router.push({ pathname: '/listing/[id]', params: { id: p.id } }))}
                    accessibilityRole="link"
                    accessibilityLabel={`${p.title}, ${p.brand}`}>
                    <ProductImage listing={p} style={s.pieceImage} radius={8} iconSize={18} recyclingKey={p.id} />
                    <View style={s.pieceText}>
                      <Text style={s.pieceBrand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                        {p.brand}
                      </Text>
                      <Text style={s.pieceTitle} numberOfLines={2}>
                        {p.title.toLowerCase()}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        ) : (
          <View style={[s.columns, wide && s.columnsWide]} key="idle">
            <View style={[s.column, wide && s.columnWide, wide && s.columnNarrow]}>
              {recent.length > 0 && (
                <>
                  <View style={s.headingRow}>
                    <Heading>recent</Heading>
                    <Pressable onPress={clearRecent} hitSlop={8} accessibilityRole="button" accessibilityLabel="clear recent searches">
                      {({ hovered }) => (
                        <Text style={[s.headingLink, hovered && s.headingLinkHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          clear
                        </Text>
                      )}
                    </Pressable>
                  </View>
                  {recent.slice(0, 5).map((r) => (
                    <Row
                      key={`${r.query}|${r.descriptors.join(',')}`}
                      icon={(color) => <ClockIcon size={18} color={color} />}
                      label={r.query.toLowerCase()}
                      note={r.descriptors.join(' · ')}
                      onPress={() => run(r.query, r.descriptors)}
                      accessibilityLabel={`search again for ${r.query}`}
                    />
                  ))}
                </>
              )}
              <Heading>trending</Heading>
              {TRENDING_SEARCHES.slice(0, wide ? undefined : 4).map((t, i) => (
                <Pressable
                  key={t}
                  style={({ hovered }) => [s.trend, enter({ opacity: 0, transform: 'translateX(-10px)' }, Dur.slow, stagger(i, 45)), hovered && s.rowHover]}
                  onPress={() => run(t)}
                  accessibilityRole="button"
                  accessibilityLabel={`search for ${t}`}>
                  {({ hovered }) => (
                    <>
                      <Text style={s.trendNum} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                        {String(i + 1).padStart(2, '0')}
                      </Text>
                      <Text style={[s.trendText, wide && s.trendTextWide, hovered && s.trendTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                        {t}
                      </Text>
                      <View style={[s.arrow, hovered && s.arrowOn]}>
                        <ArrowIcon size={18} color={Brand.red} weight={2.2} />
                      </View>
                    </>
                  )}
                </Pressable>
              ))}
            </View>
            {/* A phone gets three plain doors into the shop instead of two
                clouds of category chips and the sizes prompt. */}
            {!wide ? (
              <View style={s.column}>
                <Heading>shop</Heading>
                <View style={s.chips}>
                  <Jump label="women" strong onPress={go(() => router.push('/shop/women'))} />
                  <Jump label="men" strong onPress={go(() => router.push('/shop/men'))} />
                  <Jump label="everything" strong onPress={go(() => router.push('/shop/all'))} />
                </View>
              </View>
            ) : (
            <View style={[s.column, wide && s.columnWide]}>
              {(['women', 'men'] as const).map((d) => (
                <View key={d}>
                  <Heading>{`jump to ${d}`}</Heading>
                  <View style={s.chips}>
                    <Jump label={`all ${d}`} strong onPress={go(() => router.push(d === 'women' ? '/shop/women' : '/shop/men'))} />
                    {KINDS.filter((k) => k.departments.includes(d))
                      .slice(0, 9)
                      .map((k) => (
                        <Jump
                          key={k.key}
                          label={k.label}
                          accessibilityLabel={`${d}’s ${k.label}`}
                          onPress={go(() => router.push({ pathname: d === 'women' ? '/shop/women' : '/shop/men', params: { kind: k.key } }))}
                        />
                      ))}
                  </View>
                </View>
              ))}
              <Pressable
                style={({ hovered }) => [s.fit, hovered && s.fitHover]}
                onPress={go(() => router.push('/style'))}
                accessibilityRole="link"
                accessibilityLabel="add your sizes">
                <View style={s.fitDisc}>
                  <TuneIcon size={17} color={Brand.red} />
                </View>
                <Text style={s.fitText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  add your sizes, see if yours is in stock
                </Text>
                <ChevronIcon direction="right" size={16} color={c.textDim} />
              </Pressable>
            </View>
            )}
          </View>
        )}
      </ScrollView>

      <View style={s.foot}>
        <View style={s.footNote}>
          <View style={s.live} />
          <Text style={s.footText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {retailerCount} independent shops, searched at once
          </Text>
        </View>
        <Button label="search" onPress={() => run(draft, tags)} disabled={!draft.trim()} arrow accessibilityLabel={`search all ${retailerCount} shops at once`} />
      </View>
    </View>
  );
}

/** A small-caps label over a block of suggestions. */
function Heading({ children }: { children: string }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Text style={s.heading} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
      {children}
    </Text>
  );
}

/** One suggestion line: icon, label, an arrow that slides in on hover. */
function Row({
  icon,
  label,
  note,
  strong = false,
  onPress,
  accessibilityLabel,
}: {
  icon: (color: string) => ReactNode;
  label: string;
  note?: string;
  strong?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      style={({ hovered }) => [s.row, hovered && s.rowHover]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}>
      {({ hovered }) => (
        <>
          {icon(strong ? Brand.red : c.textDim)}
          <Text style={[s.rowText, strong && s.rowTextStrong]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {label}
          </Text>
          {!!note && (
            <Text style={s.rowNote} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {note}
            </Text>
          )}
          <View style={[s.arrow, hovered && s.arrowOn]}>
            <ArrowIcon size={16} color={Brand.red} weight={2.2} />
          </View>
        </>
      )}
    </Pressable>
  );
}

/** A pill that jumps straight to a shop section. */
function Jump({ label, strong = false, onPress, accessibilityLabel }: { label: string; strong?: boolean; onPress: () => void; accessibilityLabel?: string }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      style={({ hovered }) => [s.jump, strong && s.jumpStrong, hovered && s.jumpHover]}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}>
      {({ hovered }) => (
        <Text style={[s.jumpText, strong && s.jumpTextStrong, hovered && s.jumpTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/**
 * The field's placeholder, cycling through things worth searching for while
 * it's empty — a nudge towards being specific. Holds still with "reduce
 * motion" on, and while there's text in the field.
 */
function useCyclingHint(examples: string[], active: boolean): string {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const cycling = active && !reduced;
  useEffect(() => {
    if (!cycling) return;
    const timer = setInterval(() => setI((n) => (n + 1) % examples.length), 2200);
    return () => clearInterval(timer);
  }, [cycling, examples.length]);
  return `try “${examples[i]}”`;
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    body: { flex: 1, minHeight: 0 },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14, paddingBottom: 10 },
    fieldRowWide: { gap: 18, paddingTop: 26, paddingBottom: 14 },
    input: {
      flex: 1,
      minWidth: 0,
      fontFamily: Fonts.display,
      fontSize: TextSize.small,
      letterSpacing: -0.3,
      color: c.text,
      paddingVertical: 6,
      ...web({ outlineStyle: 'none' }),
    },
    inputWide: { fontSize: TextSize.medium, letterSpacing: -1 },
    clear: { paddingHorizontal: 10, height: 30, borderRadius: 999, justifyContent: 'center', borderWidth: 1, borderColor: c.lineStrong, ...transition('border-color, background-color') },
    clearHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    clearText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, ...transition('transform, background-color') },
    closeHover: { backgroundColor: c.bgSunk, transform: [{ rotate: '90deg' }] },
    rule: {
      height: 3,
      backgroundColor: Brand.red,
      transformOrigin: 'left',
      ...web({
        animationKeyframes: { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        animationDuration: '700ms',
        animationTimingFunction: Ease.out,
        animationFillMode: 'both',
      }),
    },

    details: { paddingTop: 12, gap: 10 },
    tagRow: { flexDirection: 'row', gap: 8 },
    tagInput: {
      flex: 1,
      height: 44,
      paddingHorizontal: 18,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      backgroundColor: c.bg,
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.text,
      ...web({ outlineStyle: 'none' }),
    },
    tagAdd: { width: 44, height: 44, borderRadius: 22, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 999, backgroundColor: c.accentSoft, ...transition('opacity') },
    tagHover: { opacity: 0.75 },
    tagText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: Brand.red },

    scroll: { flex: 1, minHeight: 0 },
    scrollContent: { paddingTop: 6, paddingBottom: 18 },
    columns: { gap: 4 },
    columnsWide: { flexDirection: 'row', gap: 48 },
    column: { minWidth: 0 },
    columnWide: { flex: 1 },
    columnNarrow: { flex: 0.85 },

    headingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    heading: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, textTransform: 'uppercase', color: c.textFaint, marginTop: 18, marginBottom: 6 },
    headingLink: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    headingLinkHover: { color: Brand.red, textDecorationLine: 'underline' },

    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 10, ...transition('background-color', Dur.fast) },
    rowHover: { backgroundColor: c.bg },
    rowText: { flexShrink: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    rowTextStrong: { fontFamily: Fonts.sansBold, color: Brand.red },
    rowNote: { flexShrink: 2, fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textFaint },
    // Slides in from the left as the row is hovered — the "go" cue.
    arrow: { marginLeft: 'auto', opacity: 0, transform: [{ translateX: -8 }], ...transition('opacity, transform') },
    arrowOn: { opacity: 1, transform: [{ translateX: 0 }] },

    trend: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 46, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 10, ...transition('background-color', Dur.fast) },
    trendNum: { width: 26, fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.red },
    trendText: { fontFamily: Fonts.display, fontSize: TextSize.small, letterSpacing: -0.2, color: c.text, ...transition('color, transform') },
    trendTextWide: { fontSize: TextSize.small },
    trendTextHover: { color: Brand.red, transform: [{ translateX: 4 }] },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    jump: { paddingHorizontal: 14, height: 34, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: c.card, ...transition('border-color, background-color, transform') },
    jumpStrong: { borderColor: Brand.red },
    jumpHover: { borderColor: Brand.red, backgroundColor: c.accentSoft, transform: [{ translateY: -1 }] },
    jumpText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    jumpTextStrong: { fontFamily: Fonts.sansBold, color: Brand.red },
    jumpTextHover: { color: Brand.red },

    fit: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, paddingLeft: 8, paddingRight: 16, minHeight: 52, borderRadius: 999, borderWidth: 1.5, borderColor: c.line, ...transition('border-color, background-color') },
    fitHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    fitDisc: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    fitText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },

    pieces: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
    piece: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 6, borderRadius: 12, ...transition('background-color', Dur.fast) },
    pieceWide: { width: '50%' },
    pieceHover: { backgroundColor: c.bg },
    pieceImage: { width: 54, height: 68 },
    pieceText: { flex: 1, minWidth: 0 },
    pieceBrand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, textTransform: 'uppercase', color: Brand.red },
    pieceTitle: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 18, color: c.text, marginTop: 2 },

    foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
    footNote: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    // A slow-pulsing red dot: the shops are being read live.
    live: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: Brand.red,
      ...web({
        animationKeyframes: { '0%': { opacity: 1 }, '50%': { opacity: 0.35 }, '100%': { opacity: 1 } },
        animationDuration: '1800ms',
        animationTimingFunction: 'ease-in-out',
        animationIterationCount: 'infinite',
      }),
    },
    footText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
  });
