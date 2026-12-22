import { useRef } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { Dur, Ease, web } from '@/constants/motion';
import { Fonts } from '@/constants/theme';

const MARK = require('../assets/images/shroo-mark.png');
const ASPECT = 1165 / 321; // the shroo-mark.png wordmark (see scripts/generateBrandAssets.py)

const LETTERS = ['S', 'H', 'R', 'O', 'O'];

/**
 * How the wordmark sits in Noot, in ems of the font size — measured from the
 * font file against the logo artwork, so the live text lands exactly where
 * the drawn logo's letters do:
 *   - the letters stand `CAP` tall (from the O's undershoot to the R's top);
 *   - the logo is tracked tighter than the font's own spacing, by `TRACK`;
 *   - `TRIM_L` / `TRIM_R` are the blank side-bearings of the S and the last O,
 *     cut off so the mark's box is the ink and nothing more;
 *   - `DROP` moves the letters down to centre them on a line box as tall as
 *     the caps (Noot rides high on its line).
 */
const CAP = 0.7754;
const TRACK = -0.068;
const TRIM_L = -0.0547;
const TRIM_R = -0.0474;
const DROP = 0.1247;

/** How far (in letter-widths) the pointer's pull reaches either side of it. */
const REACH = 1.7;

/**
 * The "SHROO" wordmark. A single-colour shape, so `color` tints it —
 * off-white on red, red on light.
 *
 * On the website it's live text in Noot, the face the logo was drawn in, one
 * letter at a time — which is what lets it move:
 *   - `animateIn`: the letters drop into place one after another on load;
 *   - `interactive`: the letters swell and lean towards the pointer as it
 *     passes over them, like a hand run along a row of books, and every so
 *     often a ripple runs through the word on its own.
 * Both are skipped with "reduce motion" on (the global rule in
 * `app/+html.tsx`; the pointer effect checks for itself).
 *
 * The app shows the logo artwork itself, untouched.
 */
export function ShrooLogo({
  height = 20,
  color = '#FBF3E7',
  interactive = false,
  animateIn = false,
  fill = false,
}: {
  /** The letters' height, in px. Not used with `fill`. */
  height?: number;
  /** As wide as the box it's in, whatever that is — on the website with no measuring, so it's right in the pre-rendered page too. */
  fill?: boolean;
  color?: string;
  interactive?: boolean;
  animateIn?: boolean;
}) {
  const box = useRef<View>(null);

  if (fill) return <FilledLogo color={color} />;
  if (Platform.OS !== 'web') {
    return <Image source={MARK} style={{ height, width: height * ASPECT, tintColor: color }} resizeMode="contain" accessibilityRole="image" accessibilityLabel="Shroo" />;
  }

  const size = height / CAP;

  // Straight on the DOM, not through state: this runs on every pointer move.
  const letters = () => Array.from((box.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[data-letter]') ?? []);
  const lean = (clientX: number) => {
    const node = box.current as unknown as HTMLElement | null;
    if (!node || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = node.getBoundingClientRect();
    const at = ((clientX - rect.left) / rect.width) * LETTERS.length;
    letters().forEach((el, i) => {
      const d = i + 0.5 - at;
      const near = Math.max(0, 1 - Math.abs(d) / REACH);
      const pull = near * near * (3 - 2 * near);
      el.style.transition = `transform ${Dur.fast}ms ${Ease.out}`;
      el.style.transform = `translateY(${(-0.13 * pull).toFixed(3)}em) scale(${(1 + 0.2 * pull).toFixed(3)}) rotate(${(Math.sign(d) * -5 * pull * Math.min(1, Math.abs(d) * 2)).toFixed(2)}deg)`;
    });
  };
  const settle = () => {
    letters().forEach((el, i) => {
      el.style.transition = `transform ${Dur.slow + 160}ms ${Ease.spring} ${i * 24}ms`;
      el.style.transform = '';
    });
  };

  return (
    <View
      ref={box}
      style={[s.row, { height }]}
      accessibilityRole="image"
      accessibilityLabel="Shroo"
      onPointerMove={interactive ? (e) => lean(e.nativeEvent.clientX) : undefined}
      onPointerLeave={interactive ? settle : undefined}>
      {LETTERS.map((letter, i) => (
        // Three layers per letter, one job each, so no movement overrides
        // another: the drop-in, the idle ripple, and the pointer's pull.
        <View
          key={i}
          aria-hidden
          style={[
            { marginLeft: size * (i === 0 ? TRIM_L : TRACK), marginRight: i === LETTERS.length - 1 ? size * TRIM_R : 0, paddingTop: size * DROP, height },
            animateIn &&
              web({
                animationKeyframes: {
                  '0%': { opacity: 0, transform: 'translateY(-70%) rotate(-14deg) scale(0.7)' },
                  '60%': { opacity: 1 },
                  '100%': { opacity: 1, transform: 'none' },
                },
                animationDuration: '760ms',
                animationTimingFunction: Ease.spring,
                animationDelay: `${120 + i * 80}ms`,
                animationFillMode: 'both',
              }),
          ]}>
          <View
            style={
              interactive &&
              web({
                // A ripple through the word every nine seconds: each letter
                // hops in the first moments of the cycle, then stands still.
                animationKeyframes: {
                  '0%': { transform: 'translateY(0) rotate(0deg)' },
                  '2.2%': { transform: 'translateY(-16%) rotate(-5deg)' },
                  '4.6%': { transform: 'translateY(3%) rotate(2deg)' },
                  '6.5%': { transform: 'translateY(0) rotate(0deg)' },
                  '100%': { transform: 'translateY(0) rotate(0deg)' },
                },
                animationDuration: '9s',
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${4000 + i * 95}ms`,
              })
            }>
            <Text
              {...{ dataSet: { letter: '' } }}
              style={[s.letter, { fontSize: size, lineHeight: height, color }, web({ willChange: 'transform', transformOrigin: '50% 80%', userSelect: 'none' })]}
              maxFontSizeMultiplier={1}>
              {letter}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The word's width in ems, set as above: a hair wider than the artwork's, measured in the browser. */
const INK_W = 2.8204;

/** The wordmark set to its container's own width (CSS container units: 100cqw is that width). */
function FilledLogo({ color }: { color: string }) {
  if (Platform.OS !== 'web') {
    return <Image source={MARK} style={{ width: '100%', height: undefined, aspectRatio: ASPECT, tintColor: color }} resizeMode="contain" accessibilityRole="image" accessibilityLabel="Shroo" />;
  }
  // `ems` of the font size that makes the word exactly as wide as the box.
  const of = (ems: number) => `calc(100cqw * ${(ems / INK_W).toFixed(5)})` as unknown as number;
  return (
    <View style={[s.fill, { containerType: 'inline-size' } as object]} accessibilityRole="image" accessibilityLabel="Shroo">
      <View style={s.row} aria-hidden>
        {LETTERS.map((letter, i) => (
          <View key={i} style={{ marginLeft: of(i === 0 ? TRIM_L : TRACK), marginRight: i === LETTERS.length - 1 ? of(TRIM_R) : 0, paddingTop: of(DROP), height: of(CAP) }}>
            <Text style={[s.letter, { fontSize: of(1), lineHeight: of(CAP), color }, web({ userSelect: 'none' })]} maxFontSizeMultiplier={1}>
              {letter}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { width: '100%', aspectRatio: ASPECT },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  letter: { fontFamily: Fonts.logo },
});
