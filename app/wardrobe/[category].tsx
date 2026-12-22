import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { WordLink } from '@/components/grid/Grid';
import { TrashIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { WardrobeView } from '@/components/wardrobe/WardrobeView';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { normalizeCategory, UNSORTED, useWardrobe } from '@/contexts/WardrobeContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** One wardrobe, opened: its pieces, what they come to, and renaming or deleting it. */
export default function CategoryScreen() {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const { category } = useLocalSearchParams<{ category?: string }>();
  const cat = normalizeCategory(category ?? UNSORTED) || UNSORTED;
  const isUnsorted = cat.toLowerCase() === UNSORTED.toLowerCase();

  const { itemsIn, categoryTotal, categoryExists, takeOut, remove, renameCategory, removeCategory } = useWardrobe();

  const [sheet, setSheet] = useState<'rename' | 'delete' | null>(null);
  // A rename onto a name that's already taken waits here for a yes.
  const [mergeInto, setMergeInto] = useState<string | null>(null);

  const items = itemsIn(cat);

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

  return (
    <View style={s.screen}>
      <WardrobeView
        title={cat}
        current={cat}
        items={items}
        total={categoryTotal(cat)}
        note={
          isUnsorted ? null : (
            <View style={s.manage}>
              <WordLink role="button" onPress={() => setSheet('rename')} label={`${cat}, rename wardrobe`}>
                rename
              </WordLink>
              <WordLink role="button" onPress={() => setSheet('delete')} label="delete wardrobe">
                delete
              </WordLink>
            </View>
          )
        }
        onRemove={(it) => (isUnsorted ? remove(it.id) : takeOut(it.id, cat, { dropIfLast: true }))}
        onBuy={() => router.push({ pathname: '/checkout', params: { category: cat } })}
        empty={isUnsorted ? 'nothing unsorted right now.' : 'nothing here yet. press “save” on anything you like and tick this one.'}
      />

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

      <WardrobeUndoBar />
    </View>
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
    manage: { flexDirection: 'row', gap: 20, marginTop: 10 },
    deleteChoices: { gap: 8 },
    choices: { flexDirection: 'row', gap: 10, marginTop: 6 },
    choice: { flex: 1, alignSelf: 'auto' },
    newRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.line },
    newRowFirst: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
    newInput: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 18, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.lineStrong, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
  });
