import { useRouter } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Col, Row, WordLink, Words } from '@/components/grid/Grid';
import { ProductImage } from '@/components/ProductImage';
import { PHOTO_ASPECT } from '@/components/SearchTile';
import { listRetailers, searchProducts, type Product } from '@/constants/catalog';
import { web } from '@/constants/motion';
import { KINDS, TRENDING_SEARCHES } from '@/constants/shopping';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { tidyName } from '@/constants/tidy';
import { useSearch } from '@/contexts/SearchContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useCatalogLoadStatus } from '@/hooks/useCatalogLoadStatus';
import { useReducedMotion } from '@/hooks/useReducedMotion';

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

  const heading = (words: string) => (
    <Words bold header={2} style={!wide && s.heading}>
      {words}
    </Words>
  );
  const kinds = (d: 'women' | 'men') => (
    <>
      <WordLink bold tall={!wide} onPress={go(() => router.push(d === 'women' ? '/shop/women' : '/shop/men'))} label={`all ${d}`}>
        {d}
      </WordLink>
      {wide &&
        KINDS.filter((k) => k.departments.includes(d)).map((k) => (
          <WordLink key={k.key} label={`${d}’s ${k.label}`} onPress={go(() => router.push({ pathname: d === 'women' ? '/shop/women' : '/shop/men', params: { kind: k.key } }))}>
            {k.label}
          </WordLink>
        ))}
    </>
  );
  const trending = TRENDING_SEARCHES.slice(0, wide ? undefined : 4).map((t) => (
    <WordLink key={t} role="button" tall={!wide} onPress={() => run(t)} label={`search for ${t}`}>
      {t}
    </WordLink>
  ));
  const recents = recent.slice(0, 5).map((r) => (
    <WordLink key={`${r.query}|${r.descriptors.join(',')}`} role="button" tall={!wide} onPress={() => run(r.query, r.descriptors)} label={`search again for ${r.query}`}>
      {[r.query.toLowerCase(), ...r.descriptors].join(', ')}
    </WordLink>
  ));
  const forget = (
    <WordLink role="button" tall={!wide} onPress={clearRecent} label="clear recent searches">
      clear these
    </WordLink>
  );
  const matches = (
    <>
      <WordLink role="button" bold tall={!wide} onPress={() => run(draft, tags)} label={`search every shop for ${draft.trim()}`}>
        {`search every shop for “${draft.trim()}”`}
      </WordLink>
      {sections.map((sec) => (
        <WordLink key={sec.key} tall={!wide} onPress={go(() => router.push({ pathname: sec.department === 'women' ? '/shop/women' : '/shop/men', params: { kind: sec.kind } }))}>
          {sec.label}
        </WordLink>
      ))}
      {shops.map((r) => (
        <WordLink key={r.id} role="button" tall={!wide} onPress={() => run(r.name)} label={`everything from ${r.name}`}>
          {r.name}
        </WordLink>
      ))}
    </>
  );
  const across = wide ? 4 : 2;
  const found = pieces.slice(0, 4);
  const answers = (
    <View style={s.answers}>
      {heading(found.length > 0 ? 'pieces' : ready ? 'no pieces match that yet, try fewer words' : 'loading the shops…')}
      {Array.from({ length: Math.ceil(found.length / across) }, (_, r) => (
        <Row key={r} flush>
          {Array.from({ length: across }, (_unused, i) => {
            const p = found[r * across + i];
            return (
              <Col key={p?.id ?? i}>
                {p && (
                  <Pressable onPress={go(() => router.push({ pathname: '/listing/[id]', params: { id: p.id } }))} accessibilityRole="link" accessibilityLabel={`${p.title}, ${p.brand}`} style={web({ cursor: 'pointer' })}>
                    <ProductImage listing={p} style={s.photo} iconSize={18} recyclingKey={p.id} />
                    <Words bold lines={1} style={s.under}>
                      {tidyName(p.title)}
                    </Words>
                    <Words lines={1}>{p.brand}</Words>
                  </Pressable>
                )}
              </Col>
            );
          })}
        </Row>
      ))}
    </View>
  );

  return (
    <View style={s.body}>
      <View style={[s.field, wide && s.fieldWide]}>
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
        <View style={s.fieldWords}>
          {draft.length > 0 && (
            <WordLink role="button" bold on onPress={() => run(draft, tags)} label={`search all ${retailerCount} shops at once`}>
              search
            </WordLink>
          )}
          {draft.length > 0 && (
            <WordLink role="button" onPress={() => setDraft('')} label="clear the search field">
              clear
            </WordLink>
          )}
          <WordLink role="button" onPress={onClose} label="close search">
            close
          </WordLink>
        </View>
      </View>

      {showDetails && (
        <View style={s.details}>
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
          {tagDraft.trim().length > 0 && (
            <WordLink role="button" bold onPress={addTag} label="add detail">
              add
            </WordLink>
          )}
          {tags.map((t) => (
            <WordLink key={t} role="button" bold on onPress={() => setTags(tags.filter((x) => x !== t))} label={`remove detail ${t}`}>
              {t}
            </WordLink>
          ))}
        </View>
      )}

      <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {typing ? (
          wide ? (
            <Row flush>
              <Col span={2} rule>
                {matches}
              </Col>
              <Col span={4} rule>
                {answers}
              </Col>
            </Row>
          ) : (
            <View style={s.stack}>
              <Row flush>
                <Col rule>{matches}</Col>
              </Row>
              <Row flush>
                <Col rule>{answers}</Col>
              </Row>
            </View>
          )
        ) : wide ? (
          <Row flush>
            <Col rule>
              {heading('trending')}
              {trending}
            </Col>
            {recent.length > 0 ? (
              <Col rule>
                {heading('recent')}
                {recents}
                {forget}
              </Col>
            ) : (
              <Col />
            )}
            <Col />
            <Col rule>{kinds('women')}</Col>
            <Col rule>{kinds('men')}</Col>
            <Col rule>
              <WordLink bold onPress={go(() => router.push('/shop/all'))}>
                everything
              </WordLink>
              <WordLink onPress={go(() => router.push('/shops'))}>all the shops</WordLink>
              <WordLink onPress={go(() => router.push('/style'))}>your sizes</WordLink>
            </Col>
          </Row>
        ) : (
          <View style={s.stack}>
            {recent.length > 0 && (
              <Row flush>
                <Col rule>
                  {heading('recent')}
                  {recents}
                  {forget}
                </Col>
              </Row>
            )}
            <Row flush>
              <Col rule>
                {heading('trending')}
                {trending}
              </Col>
              <Col rule>
                {kinds('women')}
                {kinds('men')}
                <WordLink bold tall onPress={go(() => router.push('/shop/all'))}>
                  everything
                </WordLink>
              </Col>
            </Row>
          </View>
        )}
      </ScrollView>
    </View>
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
    field: { flexDirection: 'row', alignItems: 'flex-end', gap: 20, paddingTop: 20, paddingBottom: 10 },
    fieldWide: { paddingTop: 40, paddingBottom: 20 },
    // The words you type are the biggest thing here, as the page's name is elsewhere.
    input: { flex: 1, minWidth: 0, height: 40, padding: 0, fontFamily: Fonts.sansBold, fontSize: TextSize.medium, letterSpacing: -0.5, color: c.text, ...web({ outlineStyle: 'none' }) },
    inputWide: { height: 72, fontSize: TextSize.large, letterSpacing: -1.5 },
    fieldWords: { flexDirection: 'row', gap: 20, paddingBottom: 10 },

    details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, marginBottom: 20, borderTopWidth: 1, borderTopColor: c.text },
    tagInput: { flexGrow: 1, minWidth: 260, height: 44, padding: 0, fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.text, ...web({ outlineStyle: 'none' }) },

    scroll: { flex: 1, minHeight: 0 },
    content: { paddingBottom: 40 },
    stack: { gap: 40 },
    // On a phone it stands as tall as the words beside it, so the two columns share their lines.
    heading: { lineHeight: 44 },
    answers: { gap: 20 },
    photo: { width: '100%', aspectRatio: PHOTO_ASPECT },
    under: { marginTop: 10 },
  });
