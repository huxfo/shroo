import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { WordLink, Words } from '@/components/grid/Grid';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import type { Product } from '@/constants/catalog';
import { web } from '@/constants/motion';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { normalizeCategory, SUGGESTED_CATEGORIES, UNSORTED, useWardrobe } from '@/contexts/WardrobeContext';

/**
 * Saving goes through a small pop-up: tick every wardrobe the piece should be
 * in — as many as you like — or create a new one and name it. Tapping the
 * wardrobe icon on something already saved opens the same pop-up with its
 * wardrobes ticked, so it can go in another one too, come out of one, or be
 * unsaved altogether. One picker for the whole app, mounted once inside
 * `WardrobeProvider` (`app/_layout.tsx`); any save button calls
 * `useSaveToWardrobe()`.
 */
type PickerValue = { saveToWardrobe: (product: Product) => void };

const PickerContext = createContext<PickerValue | null>(null);

export function useSaveToWardrobe(): (product: Product) => void {
  const ctx = useContext(PickerContext);
  if (!ctx) throw new Error('useSaveToWardrobe must be used within WardrobePickerProvider');
  return ctx.saveToWardrobe;
}

export function WardrobePickerProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null);
  // Stable for the life of the app — product tiles hold on to their save handler.
  const saveToWardrobe = useCallback((p: Product) => setProduct(p), []);
  const value = useMemo(() => ({ saveToWardrobe }), [saveToWardrobe]);

  return (
    <PickerContext.Provider value={value}>
      {children}
      {product && <WardrobePicker product={product} onClose={() => setProduct(null)} />}
    </PickerContext.Provider>
  );
}

function WardrobePicker({ product, onClose }: { product: Product; onClose: () => void }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { allCategories, itemsIn, categoryExists, isSaved, isIn, toggle, addTo, takeOut, remove } = useWardrobe();
  const wardrobes = allCategories.filter((name) => name !== UNSORTED);
  const saved = isSaved(product.id);
  const [creating, setCreating] = useState(wardrobes.length === 0);
  const [name, setName] = useState('');

  const flip = (wardrobe: string) => {
    if (isIn(product.id, wardrobe)) takeOut(product.id, wardrobe);
    else addTo(product, wardrobe);
  };
  const create = (raw: string) => {
    const norm = normalizeCategory(raw);
    if (!norm) return;
    addTo(product, norm);
    setName('');
    setCreating(false);
  };
  const suggestions = SUGGESTED_CATEGORIES.filter((sug) => !categoryExists(sug)).slice(0, 4);
  const trimmed = name.trim();
  const tickedCount = wardrobes.filter((w) => isIn(product.id, w)).length;

  return (
    <Sheet title={saved ? 'your wardrobes' : 'save to wardrobes'} note={product.title} onClose={onClose}>
      {wardrobes.length > 0 && (
        <>
          <Words>tick every wardrobe it belongs in</Words>
          <ScrollView style={s.list}>
            {wardrobes.map((w) => {
              const count = itemsIn(w).length;
              const on = isIn(product.id, w);
              return (
                <Pressable key={w} style={s.row} onPress={() => flip(w)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${w}, ${count} ${count === 1 ? 'piece' : 'pieces'}`}>
                  <View style={[s.box, on && s.boxOn]}>{on && <CheckIcon size={14} color={Brand.offWhite} weight={2.6} />}</View>
                  <Words bold={on} lines={1} style={s.rowName}>
                    {w.toLowerCase()}
                  </Words>
                  <Words>{count}</Words>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}

      {creating ? (
        <View>
          <View style={s.inputRow}>
            <TextInput
              style={s.input}
              value={name}
              onChangeText={setName}
              placeholder="name your wardrobe"
              placeholderTextColor={c.textFaint}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => create(name)}
              accessibilityLabel="new wardrobe name"
              maxLength={40}
            />
            <WordLink role="button" bold on={!!trimmed} disabled={!trimmed} onPress={() => create(name)} label="create wardrobe and add this" style={s.middle}>
              create
            </WordLink>
          </View>
          {trimmed.length > 0 && categoryExists(trimmed) && <Words>you already have this one, it’ll go in there.</Words>}
          <View style={s.suggestions}>
            {suggestions.map((sug) => (
              <WordLink key={sug} role="button" onPress={() => create(sug)} label={`create ${sug} and add this`} style={s.suggestion}>
                {sug.toLowerCase()}
              </WordLink>
            ))}
          </View>
        </View>
      ) : (
        <View style={s.newRow}>
          <WordLink role="button" bold tall onPress={() => setCreating(true)}>
            create a wardrobe
          </WordLink>
        </View>
      )}

      <View style={s.foot}>
        {saved ? (
          <WordLink
            role="button"
            bold
            onPress={() => {
              remove(product.id);
              onClose();
            }}
            label="remove from saved, out of every wardrobe"
            style={s.middle}>
            remove from saved
          </WordLink>
        ) : (
          // No need to sort it now: one tap saves it, and it can go in a wardrobe later.
          <WordLink
            role="button"
            bold
            onPress={() => {
              toggle(product);
              onClose();
            }}
            label="save without a wardrobe"
            style={s.middle}>
            just save it
          </WordLink>
        )}
        <Button label="done" onPress={onClose} accessibilityLabel={tickedCount > 0 ? `done, in ${tickedCount} ${tickedCount === 1 ? 'wardrobe' : 'wardrobes'}` : 'done'} />
      </View>
    </Sheet>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    list: { flexGrow: 0, marginTop: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 20, height: 44, borderTopWidth: 1, borderTopColor: c.text, ...web({ cursor: 'pointer' }) },
    rowName: { flex: 1 },
    box: { width: 20, height: 20, borderWidth: 2, borderColor: c.text, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    middle: { alignSelf: 'center' },
    newRow: { borderTopWidth: 1, borderTopColor: c.text },
    foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 20, marginTop: 20 },

    inputRow: { flexDirection: 'row', gap: 20, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.text },
    input: { flex: 1, minWidth: 0, height: 44, padding: 0, fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.text, ...web({ outlineStyle: 'none' }) },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, marginTop: 10 },
    suggestion: { minHeight: 32, justifyContent: 'center' },
  });
