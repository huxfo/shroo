import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { CheckIcon, PlusIcon, TrashIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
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
          <Text style={s.lead} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            tick every wardrobe it belongs in
          </Text>
          <ScrollView style={s.list} contentContainerStyle={s.listContent}>
            {wardrobes.map((w) => {
              const count = itemsIn(w).length;
              const on = isIn(product.id, w);
              return (
                <Pressable
                  key={w}
                  style={({ hovered }) => [s.row, transition('background-color', Dur.fast), hovered && s.rowHover]}
                  onPress={() => flip(w)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${w}, ${count} ${count === 1 ? 'piece' : 'pieces'}`}>
                  <View style={[s.box, transition('background-color, border-color', Dur.fast, Ease.out), on && s.boxOn]}>
                    {on && <CheckIcon size={15} color={Brand.offWhite} weight={2.6} />}
                  </View>
                  <Text style={s.rowName} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {w.toLowerCase()}
                  </Text>
                  <Text style={s.rowCount} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {count}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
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
            <Button label="create" onPress={() => create(name)} disabled={!trimmed} accessibilityLabel="create wardrobe and add this" />
          </View>
          {trimmed.length > 0 && categoryExists(trimmed) && <Text style={s.hint}>you already have this one, it’ll go in there.</Text>}
          {suggestions.length > 0 && (
            <View style={s.chips}>
              {suggestions.map((sug) => (
                <Pressable
                  key={sug}
                  style={({ hovered }) => [s.chip, transition('background-color, border-color', Dur.fast), hovered && s.chipHover]}
                  onPress={() => create(sug)}
                  accessibilityRole="button"
                  accessibilityLabel={`create ${sug} and add this`}>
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

      <View style={s.foot}>
        {saved ? (
          <Button
            label="remove from saved"
            variant="quiet"
            size="sm"
            onPress={() => {
              remove(product.id);
              onClose();
            }}
            icon={(color) => <TrashIcon size={15} color={color} weight={2} />}
            accessibilityLabel="remove from saved, out of every wardrobe"
          />
        ) : (
          // No need to sort it now: one tap saves it, and it can go in a wardrobe later.
          <Button
            label="just save it"
            variant="quiet"
            size="sm"
            onPress={() => {
              toggle(product);
              onClose();
            }}
            accessibilityLabel="save without a wardrobe"
          />
        )}
        <Button label="done" onPress={onClose} accessibilityLabel={tickedCount > 0 ? `done, in ${tickedCount} ${tickedCount === 1 ? 'wardrobe' : 'wardrobes'}` : 'done'} />
      </View>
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
    rowName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    rowCount: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    lead: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, marginBottom: 6 },
    box: { width: 26, height: 26, marginHorizontal: 5, borderRadius: 8, borderWidth: 1.75, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 16 },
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
      fontSize: TextSize.small,
      color: c.text,
      backgroundColor: c.bg,
    },
    hint: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textDim },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, ...web({ cursor: 'pointer' }) },
    chipHover: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    chipText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
  });
