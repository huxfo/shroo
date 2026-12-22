import { StyleSheet, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import { Words } from '@/components/grid/Grid';
import { Section } from '@/components/grid/Page';
import { SheetPage, useClose } from '@/components/ui/SheetPage';
import { HONEST_NOTE, YOUR_SIZE_LABEL, type EverydaySizes, type YourSizeLevel } from '@/constants/fit/yourSize';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';

const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const UK_SIZES = ['4', '6', '8', '10', '12', '14', '16', '18', '20', '22'];
const WAISTS = Array.from({ length: 17 }, (_, i) => String(24 + i));
const LEGS = ['28', '30', '32', '34', '36'];
const SHOES = Array.from({ length: 11 }, (_, i) => String(3 + i));

/** The words beside a piece's shop, and what each means. */
const LEGEND: { level: YourSizeLevel; meaning: string }[] = [
  { level: 'yes', meaning: 'your exact size is listed and in stock' },
  { level: 'close', meaning: 'only a matching label or the next size is in' },
  { level: 'no', meaning: 'your size is sold out or not made' },
];

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Your sizes: the ones you'd reach for in a shop, one tap each. Nothing to
 * measure and nothing that's only "saved for later": every answer here sets
 * the "your size" words on each piece and hides pieces sold out in your size
 * (`constants/fit/yourSize.ts`). Saves as you tap; "done" only closes the page.
 */
export default function SizesScreen() {
  const close = useClose();
  const { sizes, update } = useStylePreferences();

  // Every change writes all five answers to their own fields, and clears the
  // older free-text "bottoms" box they may have come from.
  const set = (patch: Partial<EverydaySizes>) => {
    const next = { ...sizes, ...patch };
    update({
      sizeTop: next.letter ?? '',
      sizeUk: next.uk ?? '',
      jeansWaist: next.jeansWaist ?? '',
      jeansLeg: next.jeansLeg ?? '',
      shoe: next.shoe ?? '',
      sizeBottom: '',
    });
  };
  const pick = (key: keyof EverydaySizes, value: string) => set({ [key]: sizes[key] === value ? undefined : value });

  const shoeWhole = sizes.shoe ? String(Math.floor(Number(sizes.shoe))) : undefined;
  const shoeHalf = !!sizes.shoe && Number(sizes.shoe) % 1 !== 0;

  const row = (label: string, values: string[], key: keyof EverydaySizes, spoken: string) => (
    <View>
      <Words>{label}</Words>
      <View style={s.chips}>
        {values.map((v) => (
          <FilterChip key={v} label={v} on={sizes[key] === v} onPress={() => pick(key, v)} accessibilityLabel={`${spoken} ${v}`} />
        ))}
      </View>
    </View>
  );

  const clothes = (
    <Section title="clothes">
      <Words>tap one or both. shops label sizes differently, so both help.</Words>
      {row('letter size', LETTERS, 'letter', 'letter size')}
      {row('uk size', UK_SIZES, 'uk', 'uk size')}
    </Section>
  );

  const jeans = (
    <Section title="jeans">
      <Words>waist and leg, in inches, as on the label.</Words>
      {row('waist', WAISTS, 'jeansWaist', 'jeans waist')}
      {row('leg', LEGS, 'jeansLeg', 'jeans leg')}
    </Section>
  );

  const shoes = (
    <Section title="shoes">
      <Words>uk size.</Words>
      <View style={s.chips}>
        {SHOES.map((v) => (
          <FilterChip
            key={v}
            label={v}
            on={shoeWhole === v}
            onPress={() => set({ shoe: shoeWhole === v ? undefined : shoeHalf ? `${v}.5` : v })}
            accessibilityLabel={`shoe size ${v}`}
          />
        ))}
        <FilterChip
          label="+ ½"
          on={shoeHalf}
          onPress={() => shoeWhole && set({ shoe: shoeHalf ? shoeWhole : `${shoeWhole}.5` })}
          accessibilityLabel="half size"
        />
      </View>
    </Section>
  );

  return (
    <SheetPage title="your sizes" close="done" onClose={close} intro="tap the sizes you usually wear. every piece then shows whether yours is in stock. saved as you go, on this device.">
      {clothes}
      {jeans}
      {shoes}
      <Section title="what each piece says">
        {LEGEND.map(({ level, meaning }) => (
          <View key={level}>
            <Words bold>{YOUR_SIZE_LABEL[level]}</Words>
            <Words>{meaning}</Words>
          </View>
        ))}
        <Words>{HONEST_NOTE} pieces sold out in your size are hidden from the shop pages.</Words>
      </Section>
    </SheetPage>
  );
}

const s = StyleSheet.create({
  // The words start on the column's edge and each stands in its own cell.
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
});
