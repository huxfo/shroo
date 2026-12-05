import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ArrowIcon, PlusIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { normalizeCategory, SUGGESTED_CATEGORIES, UNSORTED, useWardrobe } from '@/contexts/WardrobeContext';

/**
 * Saving goes through a small pop-up: add the piece to one of your existing
 * wardrobes, or create a new one for it. Tapping the wardrobe icon on
 * something already saved takes it back out, with no pop-up. One picker for
 * the whole app, mounted once inside `WardrobeProvider` (`app/_layout.tsx`);
 * any save button calls `useSaveToWardrobe()`.
 */
type PickerValue = { saveToWardrobe: (product: Product) => void };

const PickerContext = createContext<PickerValue | null>(null);

export function useSaveToWardrobe(): (product: Product) => void {
  const ctx = useContext(PickerContext);
  if (!ctx) throw new Error('useSaveToWardrobe must be used within WardrobePickerProvider');
  return ctx.saveToWardrobe;
}

export function WardrobePickerProvider({ children }: { children: ReactNode }) {
  const { isSaved, toggle } = useWardrobe();
  const [product, setProduct] = useState<Product | null>(null);

  // Stable for the life of the app — product tiles hold on to their save
  // handler across renders, so it reads the current saved state from a ref
  // rather than closing over a snapshot.
  const latest = useRef({ isSaved, toggle });
  useEffect(() => {
    latest.current = { isSaved, toggle };
  }, [isSaved, toggle]);
  const saveToWardrobe = useCallback((p: Product) => {
    if (latest.current.isSaved(p.id)) latest.current.toggle(p);
    else setProduct(p);
  }, []);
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
  const { allCategories, itemsIn, categoryExists, toggle } = useWardrobe();
  const wardrobes = allCategories.filter((name) => name !== UNSORTED);
  const [creating, setCreating] = useState(wardrobes.length === 0);
  const [name, setName] = useState('');

  const saveTo = (wardrobe: string) => {
    toggle(product, wardrobe);
    onClose();
  };
  const create = (raw: string) => {
    const norm = normalizeCategory(raw);
    if (!norm) return;
    saveTo(norm);
  };
  const suggestions = SUGGESTED_CATEGORIES.filter((sug) => !categoryExists(sug)).slice(0, 4);
  const trimmed = name.trim();

  return (
    <Sheet title="save to a wardrobe" note={product.title} onClose={onClose}>
      {/* No need to organise first: one tap saves it, and it can be sorted into a wardrobe later. */}
      <Button
        label="just save it"
        onPress={() => {
          toggle(product);
          onClose();
        }}
        full
        style={{ marginBottom: 14 }}
      />
      {wardrobes.length > 0 && (
        <ScrollView style={s.list} contentContainerStyle={s.listContent}>
          {wardrobes.map((w) => {
            const count = itemsIn(w).length;
            return (
              <Pressable
                key={w}
                style={({ hovered }) => [s.row, transition('background-color', Dur.fast), hovered && s.rowHover]}
                onPress={() => saveTo(w)}
                accessibilityRole="button"
                accessibilityLabel={`add to ${w}, ${count} ${count === 1 ? 'piece' : 'pieces'}`}>
                {({ hovered }) => (
                  <>
                    <View style={s.mark}>
                      <WardrobeIcon size={18} color={Brand.red} />
                    </View>
                    <Text style={s.rowName} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      {w.toLowerCase()}
                    </Text>
                    <Text style={s.rowCount} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                      {count}
                    </Text>
                    <View style={[transition('transform, opacity', Dur.base, Ease.out), s.rowGo, hovered && s.rowGoOn]}>
                      <ArrowIcon size={16} color={Brand.red} weight={2.2} />
                    </View>
                  </>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {creating ? (
        <View style={s.create}>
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
            <Button label="create" onPress={() => create(name)} disabled={!trimmed} accessibilityLabel="create wardrobe and save" />
          </View>
          {trimmed.length > 0 && categoryExists(trimmed) && <Text style={s.hint}>you already have this one — it’ll go in there.</Text>}
          {suggestions.length > 0 && (
            <View style={s.chips}>
              {suggestions.map((sug) => (
                <Pressable
                  key={sug}
                  style={({ hovered }) => [s.chip, transition('background-color, border-color', Dur.fast), hovered && s.chipHover]}
                  onPress={() => create(sug)}
                  accessibilityRole="button"
                  accessibilityLabel={`create ${sug} and save`}>
                  <PlusIcon size={12} color={Brand.red} weight={2.4} />
                  <Text style={s.chipText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {sug.toLowerCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : (
        <Pressable
          style={({ hovered }) => [s.row, s.newRow, transition('background-color', Dur.fast), hovered && s.rowHover]}
          onPress={() => setCreating(true)}
          accessibilityRole="button"
          accessibilityLabel="create a wardrobe">
          <View style={[s.mark, s.markNew]}>
            <PlusIcon size={16} color={Brand.red} weight={2.2} />
          </View>
          <Text style={[s.rowName, s.newName]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            create a wardrobe
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    list: { flexGrow: 0, marginHorizontal: -10 },
    listContent: { gap: 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 10, borderRadius: 14, ...web({ cursor: 'pointer' }) },
    rowHover: { backgroundColor: c.accentSoft },
    mark: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    markNew: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Brand.red },
    rowName: { flex: 1, fontFamily: Fonts.sansSemi, fontSize: 15.5, color: c.text },
    rowCount: { fontFamily: Fonts.sansMedium, fontSize: 13, color: c.textDim },
    rowGo: { opacity: 0, transform: [{ translateX: -6 }] },
    rowGoOn: { opacity: 1, transform: [{ translateX: 0 }] },
    newRow: { marginHorizontal: -10, marginTop: 4 },
    newName: { color: Brand.red },

    create: { paddingTop: 4, gap: 12 },
    inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    input: {
      flex: 1,
      minWidth: 0,
      height: 48,
      paddingHorizontal: 18,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      fontFamily: Fonts.sansMedium,
      fontSize: 15,
      color: c.text,
      backgroundColor: c.bg,
    },
    hint: { fontFamily: Fonts.sans, fontSize: 12.5, color: c.textDim },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    chipHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    chipText: { fontFamily: Fonts.sansSemi, fontSize: 13, color: c.text },
  });
