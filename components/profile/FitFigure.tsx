import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { Display } from '@/components/ui/Display';
import { FigureBody, SHEET_H, SHEET_W } from '@/components/wardrobe/Mannequin';
import { Dur, Ease, Moves, play, transition, web } from '@/constants/motion';
import { MEASUREMENT_KEYS, MEASUREMENT_RANGES, type MeasurementKey, type Measurements } from '@/constants/sizing';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import type { Build, Height } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/** Where each tape goes round the figure (on its 220 × 500 sheet), and where its label's line leaves it. */
const TAPES: Record<MeasurementKey, { y: number; x: number }> = {
  chestCm: { y: 112, x: 150 },
  waistCm: { y: 178, x: 140 },
  footCm: { y: 471, x: 103 },
};

// The figure stands a little taller or shorter, broader or narrower, with
// what you pick — a nod that it heard you, not a portrait.
const TALL: Record<Height, number> = { petite: 0.88, average: 0.94, tall: 0.98, 'very tall': 1 };
const BROAD: Record<Build, number> = { slim: 0.93, average: 1, athletic: 1.03, curvy: 1.06, plus: 1.11 };

const LABEL_W = 118;

/**
 * The fit page's measuring guide: the wardrobe's model with a tape drawn
 * where each of the three measurements is taken — round the chest, round the
 * waist, along the foot — and what you've entered written beside it. The
 * tape for the box you're typing in (or the label you're pointing at) goes
 * solid red, so "where do I measure?" never needs asking; pressing a label
 * takes you to its box.
 */
export function FitFigure({
  width,
  values,
  focus,
  height,
  build,
  onPick,
}: {
  /** Width of the figure itself; the labels sit in another 118px to its right. */
  width: number;
  values: Measurements | undefined;
  /** The measurement being typed, if any. */
  focus: MeasurementKey | null;
  height?: Height;
  build?: Build;
  onPick: (key: MeasurementKey) => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [over, setOver] = useState<MeasurementKey | null>(null);
  const hot = over ?? focus;

  const k = width / SHEET_W;
  const h = Math.round(SHEET_H * k);
  const sy = height ? TALL[height] : TALL.average;
  const sx = build ? BROAD[build] : 1;
  // The figure scales from its feet, so a point on it lands here on the page.
  const px = (x: number) => (SHEET_W / 2 + (x - SHEET_W / 2) * sx) * k;
  const py = (y: number) => h - (SHEET_H - y) * k * sy;

  const stroke = (key: MeasurementKey) => (hot === key || values?.[key] != null ? Brand.red : c.lineStrong);
  const tape = (key: MeasurementKey) => ({
    fill: 'none',
    stroke: stroke(key),
    strokeWidth: hot === key ? 3.4 : 2,
    strokeDasharray: hot === key || values?.[key] != null ? undefined : '5 5',
    strokeLinecap: 'round' as const,
  });

  return (
    <View style={{ width: width + LABEL_W, height: h + 18 }}>
      <View style={[{ width, height: h, transform: [{ scaleX: sx }, { scaleY: sy }] }, web({ transformOrigin: '50% 100%' }), transition('transform', Dur.slow, Ease.spring)]}>
        <Svg width={width} height={h} viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} aria-hidden>
          <FigureBody shadow={c.bgSunk} />
          <Ellipse cx={110} cy={TAPES.chestCm.y} rx={40} ry={7} {...tape('chestCm')} />
          <Ellipse cx={110} cy={TAPES.waistCm.y} rx={30} ry={6} {...tape('waistCm')} />
          <Path d="M71 465L71 477M71 471L103 471M103 465L103 477" {...tape('footCm')} />
        </Svg>
      </View>

      {MEASUREMENT_KEYS.map((key) => {
        const { x, y } = TAPES[key];
        const value = values?.[key];
        const on = hot === key;
        const left = px(x);
        const top = py(y);
        const name = MEASUREMENT_RANGES[key].label;
        return (
          <View key={key} style={s.layer} pointerEvents="box-none">
            <View style={[s.leader, { left, top: top - 0.75, width: width + 8 - left, backgroundColor: stroke(key) }, transition('background-color', Dur.fast)]} pointerEvents="none" />
            {on && (
              <View style={[s.pin, { left: left - 5, top: top - 5 }]} pointerEvents="none">
                <View style={[s.pinRing, play(Moves.ping, 1600, Ease.out, 0, 'infinite')]} />
              </View>
            )}
            <Pressable
              onPress={() => onPick(key)}
              onHoverIn={() => setOver(key)}
              onHoverOut={() => setOver(null)}
              accessibilityRole="button"
              accessibilityLabel={`${name}: ${value != null ? `${value} centimetres` : 'not set'}`}
              accessibilityHint="goes to its box"
              style={[s.label, { left: width + 14, top: top - 21 }]}>
              <Text style={[s.name, transition('color', Dur.fast), on && s.nameOn]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {name}
              </Text>
              {value != null ? (
                <View style={s.valueRow}>
                  <Display size={24} color={on ? Brand.red : c.text} header={false}>
                    {String(value)}
                  </Display>
                  <Text style={s.unit} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    cm
                  </Text>
                </View>
              ) : (
                <Text style={[s.unset, on && s.nameOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  not set
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    layer: { ...StyleSheet.absoluteFill },
    leader: { position: 'absolute', height: 1.5 },
    pin: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: Brand.red },
    pinRing: { ...StyleSheet.absoluteFill, borderRadius: 5, backgroundColor: Brand.red },
    label: { position: 'absolute', width: LABEL_W - 14, ...web({ cursor: 'pointer' }) },
    name: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.4, textTransform: 'uppercase', color: c.textDim },
    nameOn: { color: Brand.red },
    valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 3 },
    unit: { fontFamily: Fonts.sansMedium, fontSize: 12, color: c.textFaint },
    unset: { fontFamily: Fonts.sansMedium, fontSize: 13, color: c.textFaint, marginTop: 5 },
  });
