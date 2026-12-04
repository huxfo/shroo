import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import { CheckIcon, CloseIcon, LockIcon, TrashIcon, TuneIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { FitFigure } from '@/components/profile/FitFigure';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { SheetPage, useClose } from '@/components/ui/SheetPage';
import { TextField } from '@/components/ui/TextField';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { checkMeasurement, MEASUREMENT_KEYS, MEASUREMENT_RANGES, type MeasurementKey } from '@/constants/sizing';
import { STYLE_TAGS } from '@/constants/styles';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { BUILDS, HEIGHTS, useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

type Styles = ReturnType<typeof makeStyles>;

const FIELDS = MEASUREMENT_KEYS.map((key) => ({
  key,
  label: MEASUREMENT_RANGES[key].label,
  example: String(MEASUREMENT_RANGES[key].example),
  help: MEASUREMENT_RANGES[key].help,
}));

/** The letter sizes most tops come in — one tap instead of typing. Anything else still goes in the box. */
const TOP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Your fit: the sizes you wear, three measurements, and how you dress.
 *
 * The page is honest about which of those do something today. Usual sizes
 * and measurements filter the shop (`constants/fitFilter.ts`) and are marked
 * "filters your shop"; body type and style are kept and shown back to you,
 * and are marked "saved for later". Everything saves as it's typed — "done"
 * only closes the page.
 *
 * The model from the wardrobe stands beside the form with a tape drawn where
 * each measurement is taken; the tape for the box you're in goes solid red.
 */
export default function FitScreen() {
  const close = useClose();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const { selected, toggle, height, build, sizeTop, sizeBottom, notes, update, measurements, setMeasurement, clearMeasurements, hasMeasurements } = useStylePreferences();

  const [measReset, setMeasReset] = useState(0);
  // Which measurement is being typed — its tape lights up on the figure.
  const [focus, setFocus] = useState<MeasurementKey | null>(null);
  const boxes = useRef<Partial<Record<MeasurementKey, TextInput | null>>>({});

  // The five things that can filter the shop, and how many are filled in.
  const given = [sizeTop?.trim(), sizeBottom?.trim(), measurements?.chestCm, measurements?.waistCm, measurements?.footCm].filter(Boolean).length;
  const top = sizeTop?.trim().toUpperCase();

  const figure = (width: number) => (
    <FitFigure width={width} values={measurements} focus={focus} height={height} build={build} onPick={(key) => boxes.current[key]?.focus()} />
  );

  const tally = (
    <View accessible accessibilityLabel={`${given} of 5 sizes given`}>
      <View style={s.tallyRow}>
        <Display size={34} color={Brand.red} header={false}>
          {`${given}/5`}
        </Display>
        <Text style={s.tallyText}>sizes given. the more shroo knows, the fewer wrong sizes you’re shown.</Text>
      </View>
      <View style={s.track}>
        <View style={[s.trackFill, { width: `${(given / 5) * 100}%` }, transition('width', Dur.slow, Ease.out)]} />
      </View>
    </View>
  );

  const usualSize = (
    <Section s={s} wide={wide} order={0} title="the size you usually wear" note="a starting point when you haven’t given measurements." filters>
      <Text style={s.subLabel} nativeID="lbl-top">
        tops
      </Text>
      <View style={s.chips}>
        {TOP_SIZES.map((size) => {
          const on = top === size;
          return <FilterChip key={size} label={size} on={on} toggle onPress={() => update({ sizeTop: on ? '' : size })} accessibilityLabel={`usual top size ${size}`} />;
        })}
        <TextField
          style={s.sizeField}
          value={sizeTop ?? ''}
          onChangeText={(v) => update({ sizeTop: v })}
          placeholder="or type it — M"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={4}
          returnKeyType="done"
          accessibilityLabel="usual top size"
          labelId="lbl-top"
        />
      </View>

      <TextField
        label="bottoms"
        labelId="lbl-btm"
        style={[s.sizeField, s.gapTop]}
        value={sizeBottom ?? ''}
        onChangeText={(v) => update({ sizeBottom: v })}
        placeholder="e.g. 28"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
        returnKeyType="done"
        accessibilityLabel="usual bottom size"
      />
      <Text style={s.hint}>the label you’d reach for in a shop — a waist size, a dress size or a letter.</Text>
    </Section>
  );

  const measure = (
    <Section
      s={s}
      wide={wide}
      order={1}
      title="measurements"
      note="optional. only these three — they’re the ones that drive a size estimate. measure snug, in centimetres. kept on your device only."
      filters
      action={
        hasMeasurements && (
          <Pressable
            style={({ hovered }) => [s.clearMeas, transition('opacity', Dur.fast), hovered && s.clearMeasHover]}
            onPress={() => {
              clearMeasurements();
              setMeasReset((n) => n + 1);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="clear all measurements">
            <TrashIcon size={15} color={Brand.red} />
            <Text style={s.clearMeasText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} importantForAccessibility="no">
              clear
            </Text>
          </Pressable>
        )
      }>
      {/* On a phone the measuring guide sits right above the boxes it explains. */}
      {!wide && <View style={s.figureInline}>{figure(168)}</View>}
      <View style={s.measGrid}>
        {FIELDS.map((field) => (
          <MeasureField
            // "clear" bumps the count, so each box starts again empty.
            key={`${field.key}-${measReset}`}
            s={s}
            c={c}
            field={field}
            stored={measurements?.[field.key]}
            onCommit={setMeasurement}
            onFocusChange={(on) => setFocus((now) => (on ? field.key : now === field.key ? null : now))}
            inputRef={(node) => {
              boxes.current[field.key] = node;
            }}
          />
        ))}
      </View>
    </Section>
  );

  // Height and build are kept with your profile; nothing reads them yet.
  const body = (
    <Section s={s} wide={wide} order={2} title="your body type" note="saved to your profile — doesn’t affect what you see yet.">
      <Text style={s.subLabel}>height</Text>
      <View style={s.chips}>
        {HEIGHTS.map((h) => {
          const on = height === h;
          return <FilterChip key={h} label={h} on={on} toggle onPress={() => update({ height: on ? undefined : h })} accessibilityLabel={`height ${h}`} />;
        })}
      </View>
      <Text style={s.subLabel}>build</Text>
      <View style={s.chips}>
        {BUILDS.map((b) => {
          const on = build === b;
          return <FilterChip key={b} label={b} on={on} toggle onPress={() => update({ build: on ? undefined : b })} accessibilityLabel={`build ${b}`} />;
        })}
      </View>
    </Section>
  );

  // "Your style" — what shapes the feed's recommendations later; today it's
  // saved and shown back to you but doesn't filter anything.
  const dress = (
    <Section s={s} wide={wide} order={3} title="how you dress" note="saved to your profile — doesn’t affect what you see yet.">
      <View style={[s.chips, s.gapTop]}>
        {STYLE_TAGS.map((tag) => (
          <FilterChip key={tag} label={tag.toLowerCase()} on={selected.includes(tag)} toggle onPress={() => toggle(tag)} accessibilityLabel={tag} />
        ))}
      </View>
      <TextField
        label="anything else"
        labelId="lbl-notes"
        style={s.gapTop}
        tall
        value={notes ?? ''}
        onChangeText={(v) => update({ notes: v })}
        placeholder="long arms · short torso · size up in shoes"
        maxLength={160}
        accessibilityLabel="anything else about your fit"
      />
    </Section>
  );

  return (
    <SheetPage
      kicker="your profile"
      title="your fit"
      close="done"
      intro="your sizes and measurements decide what you see: once a shop confirms your size isn’t in stock, that item drops out of your feed. your style below is saved and shown back to you, but doesn’t filter anything yet.">
      <View style={s.saved}>
        <LockIcon size={15} color={c.textDim} />
        <Text style={s.savedText}>saved as you go — there’s nothing to submit.</Text>
      </View>

      {wide ? (
        <View style={s.columns}>
          <View style={s.aside}>
            <View style={s.guide}>
              <Kicker>where to measure</Kicker>
              <View style={s.figureWrap}>{figure(196)}</View>
              <View style={s.guideRule} />
              {tally}
            </View>
          </View>
          <View style={s.main}>
            {usualSize}
            {measure}
            {body}
            {dress}
            <Button label="done" onPress={close} size="lg" icon={(color) => <CheckIcon size={18} color={color} weight={2.4} />} accessibilityLabel="save and close" style={s.done} />
          </View>
        </View>
      ) : (
        <View style={s.stack}>
          <View style={s.tallyCard}>{tally}</View>
          {usualSize}
          {measure}
          {body}
          {dress}
          <Button label="done" onPress={close} size="lg" full icon={(color) => <CheckIcon size={18} color={color} weight={2.4} />} accessibilityLabel="save and close" style={s.done} />
        </View>
      )}
    </SheetPage>
  );
}

/** One block of the form: a white card with its title, the honest note, and a mark saying whether it does anything yet. */
function Section({
  s,
  wide,
  order,
  title,
  note,
  filters = false,
  action,
  children,
}: {
  s: Styles;
  wide: boolean;
  order: number;
  title: string;
  note: string;
  /** This block changes what the shop shows. Otherwise it's only kept. */
  filters?: boolean;
  /** A small control at the top right (clear, say). */
  action?: ReactNode;
  children: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Reveal delay={order * 70} style={[s.card, !wide && s.cardPhone]}>
      <View style={s.cardTop}>
        <View style={[s.mark, filters && s.markOn]}>
          {filters && <TuneIcon size={13} color={Brand.red} />}
          <Text style={[s.markText, filters && s.markTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {filters ? 'filters your shop' : 'saved for later'}
          </Text>
        </View>
        {action}
      </View>
      <Display size={wide ? 34 : 26} color={c.text} style={s.cardTitle}>
        {title}
      </Display>
      <Text style={s.cardNote}>{note}</Text>
      {children}
    </Reveal>
  );
}

function MeasureField({
  s,
  c,
  field,
  stored,
  onCommit,
  onFocusChange,
  inputRef,
}: {
  s: Styles;
  c: Palette;
  field: { key: MeasurementKey; label: string; example: string; help: string };
  stored: number | undefined;
  onCommit: (key: MeasurementKey, cm: number | undefined) => void;
  onFocusChange: (focused: boolean) => void;
  inputRef: (node: TextInput | null) => void;
}) {
  const [text, setText] = useState(stored != null ? String(stored) : '');
  // `fix` is the centimetre figure for something that looks typed in inches — offered as one tap.
  const [error, setError] = useState<{ message: string; hard: boolean; fix?: number } | null>(null);
  const [focused, setFocused] = useState(false);

  const onChangeText = (t: string) => {
    setText(t);
    const check = checkMeasurement(field.key, t);
    if (check.ok) {
      setError(null);
      onCommit(field.key, check.cm);
    } else if (check.kind === 'empty') {
      setError(null);
      onCommit(field.key, undefined);
    } else {
      setError({ message: check.message, hard: check.kind === 'range' || check.kind === 'not-a-number', fix: check.kind === 'unit' ? check.cm : undefined });
      onCommit(field.key, undefined); // an invalid value never drives a recommendation
    }
  };

  const clear = () => {
    setText('');
    setError(null);
    onCommit(field.key, undefined);
  };

  const good = !error && text.length > 0;

  return (
    <View style={s.measCell}>
      <Text style={[s.subLabel, s.measLabel, transition('color', Dur.fast), focused && s.subLabelOn]} nativeID={`lbl-${field.key}`}>
        {field.label}
      </Text>
      <View style={[s.field, transition('border-color, box-shadow', Dur.base), (focused || error) && s.fieldFocused, good && !focused && s.fieldGood]}>
        <TextInput
          ref={inputRef}
          style={[s.input, s.measInput, web({ outlineStyle: 'none' })]}
          value={text}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocusChange(true);
          }}
          onBlur={() => {
            setFocused(false);
            onFocusChange(false);
          }}
          keyboardType="decimal-pad"
          inputMode="decimal"
          maxLength={5}
          returnKeyType="done"
          placeholder={`e.g. ${field.example}`}
          placeholderTextColor={c.textFaint}
          accessibilityLabel={`${field.label} in centimetres — ${field.help}`}
          aria-labelledby={`lbl-${field.key}`}
        />
        <Text style={s.measUnit} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          cm
        </Text>
        {text.length > 0 && (
          <Pressable onPress={clear} hitSlop={12} style={({ hovered }) => [s.measClear, hovered && s.measClearHover]} accessibilityRole="button" accessibilityLabel={`clear ${field.label}`}>
            <CloseIcon size={13} color={c.textDim} weight={2.2} />
          </Pressable>
        )}
      </View>
      <View style={s.measFoot}>
        <Text style={[s.measMsg, error?.hard && s.measMsgBad]} accessibilityLiveRegion="polite">
          {error ? error.message : field.help}
        </Text>
        {error?.fix != null && (
          <Pressable
            onPress={() => onChangeText(String(error.fix))}
            style={({ hovered }) => [s.fix, transition('background-color', Dur.fast), hovered && s.fixHover]}
            accessibilityRole="button"
            accessibilityLabel={`use ${error.fix} centimetres`}>
            {({ hovered }) => (
              <Text style={[s.fixText, hovered && s.fixTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                use {error.fix}
              </Text>
            )}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    saved: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
    savedText: { fontFamily: Fonts.sansMedium, fontSize: 13, color: c.textDim },

    // Wide: the measuring guide stays put on the left while the form scrolls past it.
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, marginTop: 44 },
    aside: { width: 380, ...web({ position: 'sticky', top: 24 }) },
    main: { flex: 1, minWidth: 0, gap: 20 },
    stack: { gap: 14, marginTop: 28 },

    guide: { backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    figureWrap: { alignItems: 'center', marginTop: 18 },
    figureInline: { alignItems: 'center', marginTop: 18 },
    guideRule: { height: 1.5, backgroundColor: Brand.red, marginTop: 14, marginBottom: 18 },
    tallyCard: { backgroundColor: c.card, borderRadius: 22, padding: 18, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    tallyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    tallyText: { flex: 1, fontFamily: Fonts.sans, fontSize: 13.5, lineHeight: 19, color: c.textDim },
    track: { height: 4, borderRadius: 2, backgroundColor: c.accentSoft, marginTop: 14, overflow: 'hidden' },
    trackFill: { height: 4, borderRadius: 2, backgroundColor: Brand.red },

    card: { backgroundColor: c.card, borderRadius: 22, padding: 28, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardPhone: { padding: 18 },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
    mark: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong },
    markOn: { borderColor: c.accentSoft, backgroundColor: c.accentSoft },
    markText: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.4, textTransform: 'uppercase', color: c.textDim },
    markTextOn: { color: Brand.red },
    cardTitle: { marginTop: 14 },
    cardNote: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 21, color: c.textDim, marginTop: 8, maxWidth: 560 },

    subLabel: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, textTransform: 'uppercase', color: c.textDim, marginTop: 24, marginBottom: 10 },
    subLabelOn: { color: Brand.red },
    chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    hint: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 18, color: c.textFaint, marginTop: 8 },

    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 48,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: c.bg,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
    },
    fieldFocused: { borderColor: Brand.red, boxShadow: '0 8px 24px rgba(187,38,43,0.14)' },
    fieldGood: { borderColor: Brand.red },
    sizeField: { width: 170 },
    gapTop: { marginTop: 24 },
    input: { flex: 1, minWidth: 0, height: '100%', fontFamily: Fonts.sansSemi, fontSize: 16, color: c.text },

    clearMeas: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, ...web({ cursor: 'pointer' }) },
    clearMeasHover: { opacity: 0.65 },
    clearMeasText: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: Brand.red },

    measGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
    measCell: { flexGrow: 1, flexBasis: 170, minWidth: 0 },
    measLabel: { marginTop: 22 },
    measInput: { fontSize: 18 },
    measUnit: { fontFamily: Fonts.sansMedium, fontSize: 13, color: c.textFaint },
    measClear: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bgSunk, marginRight: -6, ...web({ cursor: 'pointer' }) },
    measClearHover: { backgroundColor: c.accentSoft },
    measFoot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8, minHeight: 26 },
    measMsg: { flexShrink: 1, fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 17, color: c.textFaint },
    measMsgBad: { color: Brand.red },
    fix: { height: 26, paddingHorizontal: 11, borderRadius: 13, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    fixHover: { backgroundColor: Brand.red },
    fixText: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 0.6, color: Brand.red },
    fixTextHover: { color: Brand.offWhite },

    done: { marginTop: 12 },
  });
