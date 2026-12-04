import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { Dur, Ease, Moves, play, transition, web } from '@/constants/motion';
import { Brand, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/** The parts of the model that can wear something, head to toe. */
export type Zone = 'layer' | 'top' | 'bottom' | 'shoes' | 'extras';

// The figure is drawn on a 220 × 500 sheet and scaled to whatever width it's given.
export const SHEET_W = 220;
export const SHEET_H = 500;
export const mannequinHeight = (width: number) => Math.round((width * SHEET_H) / SHEET_W);

type Shape = { d: string; open?: boolean };

/** Each garment as an outline over the figure. A dress replaces the top and covers the legs. */
const GARMENTS: Record<Zone | 'dress', Shape[]> = {
  top: [{ d: 'M70 80Q110 68 150 80L172 118L153 131L144 114L140 202L80 202L76 114L67 131L48 118Z' }],
  dress: [{ d: 'M70 80Q110 68 150 80L172 118L153 131L144 114L139 182L172 338Q110 352 48 338L81 182L76 114L67 131L48 118Z' }],
  bottom: [{ d: 'M79 196L141 196L148 442L118 442L110 258L102 442L72 442Z' }],
  layer: [
    { d: 'M99 75L68 79L46 112L40 248L60 252L70 142L70 232L95 232L90 132Z' },
    { d: 'M121 75L152 79L174 112L180 248L160 252L150 142L150 232L125 232L130 132Z' },
  ],
  shoes: [{ d: 'M70 440L104 440L104 460L62 460Q60 448 70 440Z' }, { d: 'M150 440L116 440L116 460L158 460Q160 448 150 440Z' }],
  extras: [{ d: 'M157 256Q168 232 179 256', open: true }, { d: 'M150 256L186 256L191 300L145 300Z' }],
};

/** Where each part's button sits on the sheet. */
const SPOTS: Record<Zone, [number, number]> = {
  top: [110, 128],
  layer: [51, 176],
  bottom: [94, 330],
  shoes: [84, 450],
  extras: [168, 280],
};

/** Back to front: trousers under the top, jacket over both, bag in the hand. */
const ORDER: Zone[] = ['bottom', 'top', 'shoes', 'layer', 'extras'];
/** Parts that show a dashed "nothing here yet" outline when empty. */
const GHOSTED: Zone[] = ['top', 'bottom', 'shoes'];

/**
 * The wardrobe's model: a plain figure that wears whatever the outfit beside
 * it holds. A part with a piece in it is drawn in (soft red), the part you're
 * pointing at — here or on its card — goes solid red, and an empty part is a
 * dashed outline. The round buttons on the figure swap that part for the
 * next piece.
 *
 * It's a diagram, not a photo-fit: it shows *which* kinds of piece a wardrobe
 * has and how they stack up, and never pretends to show the clothes
 * themselves — the photos beside it do that.
 */
export function Mannequin({
  width,
  worn,
  dress,
  hot,
  labels,
  onZone,
  onHover,
}: {
  width: number;
  /** Which parts have a piece on them. */
  worn: Record<Zone, boolean>;
  /** The top is a dress (or a jumpsuit): draw it full length, over the legs. */
  dress: boolean;
  /** The part being pointed at, if any. */
  hot: Zone | null;
  /** What each part's button says to a screen reader. */
  labels: Record<Zone, string>;
  onZone: (zone: Zone) => void;
  onHover: (zone: Zone | null) => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const height = mannequinHeight(width);
  const k = width / SHEET_W;
  const sheet = { width, height, viewBox: `0 0 ${SHEET_W} ${SHEET_H}` } as const;

  return (
    <View style={{ width, height }}>
      {/* The figure itself: a soft shape, no face, standing on its shadow. */}
      <Svg {...sheet} style={s.layer} aria-hidden>
        <FigureBody shadow={c.bgSunk} />
      </Svg>

      {ORDER.map((zone) => {
        // A dress hides whatever's on the legs; the top slot draws it.
        if (zone === 'bottom' && dress && worn.top) return null;
        const shapes = GARMENTS[zone === 'top' && dress ? 'dress' : zone];
        const on = worn[zone];
        return (
          <View key={zone} style={s.layer} pointerEvents="none">
            {GHOSTED.includes(zone) && (
              <View style={[s.layer, transition('opacity', Dur.base), { opacity: on ? 0 : 1 }]}>
                <Svg {...sheet} aria-hidden>
                  {shapes.map((g) => (
                    <Path key={g.d} d={g.d} fill="none" stroke={c.lineStrong} strokeWidth={1.4} strokeDasharray="5 5" strokeLinejoin="round" />
                  ))}
                </Svg>
              </View>
            )}
            <View style={[s.layer, transition('opacity', Dur.base), { opacity: on ? 1 : 0 }]}>
              <Svg {...sheet} aria-hidden>
                {shapes.map((g) => (
                  <Path key={g.d} d={g.d} fill={g.open ? 'none' : c.accentSoft} stroke={Brand.red} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
              </Svg>
            </View>
            <View style={[s.layer, transition('opacity', Dur.base), { opacity: on && hot === zone ? 1 : 0 }]}>
              <Svg {...sheet} aria-hidden>
                {shapes.map((g) => (
                  <Path key={g.d} d={g.d} fill={g.open ? 'none' : Brand.red} stroke={Brand.red} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
              </Svg>
            </View>
          </View>
        );
      })}

      {ORDER.map((zone, i) => {
        if (!worn[zone] || (zone === 'bottom' && dress && worn.top)) return null;
        const [x, y] = SPOTS[zone];
        return (
          <Pressable
            key={zone}
            onPress={() => onZone(zone)}
            onHoverIn={() => onHover(zone)}
            onHoverOut={() => onHover(null)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={labels[zone]}
            style={({ hovered, pressed }) => [s.spot, { left: x * k - 13, top: y * k - 13 }, transition('transform', Dur.fast, Ease.out), hovered && s.spotHover, pressed && s.spotPressed]}>
            <View style={[s.ring, play(Moves.ping, 2400, Ease.out, i * 380, 'infinite')]} />
            <View style={s.dot} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** The figure's own colour — a shade down from the page, so it sits back behind the clothes. */
const SKIN = '#E4DED3';

/**
 * The bare figure, to go inside an `Svg` on the 220 × 500 sheet — shared with
 * the fit page's measuring guide, so the model you dress and the one you
 * measure are plainly the same person.
 */
export function FigureBody({ shadow }: { shadow: string }) {
  return (
    <>
      <Ellipse cx={110} cy={468} rx={66} ry={7} fill={shadow} />
      <Path d="M71 88Q57 160 55 246M149 88Q163 160 165 246" stroke={SKIN} strokeWidth={14} strokeLinecap="round" fill="none" />
      <Path d="M95 226L90 444M125 226L130 444" stroke={SKIN} strokeWidth={22} strokeLinecap="round" fill="none" />
      <Path d="M72 84Q110 70 148 84L138 176Q147 198 145 228L75 228Q73 198 82 176Z" fill={SKIN} />
      <Path d="M103 56L117 56L118 78L102 78Z" fill={SKIN} />
      <Ellipse cx={110} cy={38} rx={19} ry={23} fill={SKIN} />
      <Ellipse cx={86} cy={453} rx={15} ry={8} fill={SKIN} />
      <Ellipse cx={134} cy={453} rx={15} ry={8} fill={SKIN} />
    </>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    layer: { ...StyleSheet.absoluteFill },
    spot: {
      position: 'absolute',
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: Brand.red,
      ...web({ cursor: 'pointer' }),
    },
    spotHover: { transform: [{ scale: 1.18 }] },
    spotPressed: { transform: [{ scale: 0.9 }] },
    ring: { ...StyleSheet.absoluteFill, borderRadius: 13, borderWidth: 1.5, borderColor: Brand.red },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.red },
  });
