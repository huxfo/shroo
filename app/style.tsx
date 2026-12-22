import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import { SizeDial } from '@/components/fit/SizeGauge';
import { CheckIcon, LockIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { SheetPage, useClose } from '@/components/ui/SheetPage';
import { HONEST_NOTE, YOUR_SIZE_LABEL, type EverydaySizes, type YourSizeLevel } from '@/constants/fit/yourSize';
import { web } from '@/constants/motion';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

type Styles = ReturnType<typeof makeStyles>;

const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const UK_SIZES = ['4', '6', '8', '10', '12', '14', '16', '18', '20', '22'];
const WAISTS = Array.from({ length: 17 }, (_, i) => String(24 + i));
const LEGS = ['28', '30', '32', '34', '36'];
const SHOES = Array.from({ length: 11 }, (_, i) => String(3 + i));

/** What the gauge on each piece means, in the order it fills. */
const LEGEND: { level: YourSizeLevel; meaning: string }[] = [
  { level: 'yes', meaning: 'your exact size is listed and in stock' },
  { level: 'close', meaning: 'only a matching label or the next size is in' },
  { level: 'no', meaning: 'your size is sold out or not made' },
];

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Your sizes: the ones you'd reach for in a shop, one tap each. Nothing to
 * measure and nothing that's only "saved for later": every answer here sets
 * the "your size" gauge on each piece and hides pieces sold out in your size
 * (`constants/fit/yourSize.ts`). Saves as you tap; "done" only closes the page.
 */
export default function SizesScreen() {
  const close = useClose();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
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
    <>
      <Text style={s.subLabel}>{label}</Text>
      <View style={s.chips}>
        {values.map((v) => (
          <FilterChip key={v} label={v} on={sizes[key] === v} onPress={() => pick(key, v)} accessibilityLabel={`${spoken} ${v}`} />
        ))}
      </View>
    </>
  );

  const clothes = (
    <Section s={s} wide={wide} order={0} title="clothes" note="tap one or both. shops label sizes differently, so both help.">
      {row('letter size', LETTERS, 'letter', 'letter size')}
      {row('uk size', UK_SIZES, 'uk', 'uk size')}
    </Section>
  );

  const jeans = (
    <Section s={s} wide={wide} order={1} title="jeans" note="waist and leg, in inches, as on the label.">
      {row('waist', WAISTS, 'jeansWaist', 'jeans waist')}
      {row('leg', LEGS, 'jeansLeg', 'jeans leg')}
    </Section>
  );

  const shoes = (
    <Section s={s} wide={wide} order={2} title="shoes" note="uk size.">
      <View style={[s.chips, s.gapTop]}>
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
          toggle
          on={shoeHalf}
          onPress={() => shoeWhole && set({ shoe: shoeHalf ? shoeWhole : `${shoeWhole}.5` })}
          accessibilityLabel="half size"
        />
      </View>
    </Section>
  );

  const legend = <Legend s={s} />;
  const done = (
    <Button label="done" onPress={close} size="lg" full={!wide} icon={(color) => <CheckIcon size={18} color={color} weight={2.4} />} accessibilityLabel="save and close" style={s.done} />
  );

  return (
    <SheetPage kicker="your profile" title="your sizes" close="done" intro="tap the sizes you usually wear. every piece then shows whether yours is in stock.">
      <View style={s.saved}>
        <LockIcon size={15} color={c.textDim} />
        <Text style={s.savedText}>saved as you go, on this device.</Text>
      </View>

      {wide ? (
        <View style={s.columns}>
          <View style={s.aside}>{legend}</View>
          <View style={s.main}>
            {clothes}
            {jeans}
            {shoes}
            {done}
          </View>
        </View>
      ) : (
        <View style={s.stack}>
          {legend}
          {clothes}
          {jeans}
          {shoes}
          {done}
        </View>
      )}
    </SheetPage>
  );
}

/** What the gauge on each piece means, and what it's worked out from. */
function Legend({ s }: { s: Styles }) {
  const { c } = useTheme();
  return (
    <View style={s.guide}>
      <Kicker>the gauge on each piece</Kicker>
      <View style={s.legend}>
        {LEGEND.map(({ level, meaning }) => (
          <View key={level} style={s.legendRow}>
            <SizeDial level={level} size={30} track={c.lineStrong} />
            <View style={s.legendWords}>
              <Text style={[s.legendLabel, level === 'no' && s.legendLabelNo]}>{YOUR_SIZE_LABEL[level]}</Text>
              <Text style={s.legendMeaning}>{meaning}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={s.guideRule} />
      <Text style={s.honest}>{HONEST_NOTE} pieces sold out in your size are hidden from the shop pages.</Text>
    </View>
  );
}

function Section({ s, wide, order, title, note, children }: { s: Styles; wide: boolean; order: number; title: string; note: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Reveal delay={order * 70} style={[s.card, !wide && s.cardPhone]}>
      <Display size={TextSize.medium} color={c.text}>
        {title}
      </Display>
      <Text style={s.cardNote}>{note}</Text>
      {children}
    </Reveal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    saved: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
    savedText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },

    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, marginTop: 44 },
    aside: { width: 340, ...web({ position: 'sticky', top: 24 }) },
    main: { flex: 1, minWidth: 0, gap: 20 },
    stack: { gap: 14, marginTop: 28 },

    guide: { backgroundColor: c.card, borderRadius: 22, padding: 22, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    legend: { gap: 14, marginTop: 16 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    legendWords: { flex: 1 },
    legendLabel: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },
    legendLabelNo: { color: c.textDim },
    legendMeaning: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 19, color: c.textDim, marginTop: 1 },
    guideRule: { height: 1.5, backgroundColor: Brand.red, marginTop: 18, marginBottom: 14 },
    honest: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textFaint },

    card: { backgroundColor: c.card, borderRadius: 22, padding: 28, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardPhone: { padding: 18 },
    cardNote: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 6, maxWidth: 560 },

    subLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.textDim, marginTop: 22, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    gapTop: { marginTop: 18 },

    done: { marginTop: 12 },
  });
