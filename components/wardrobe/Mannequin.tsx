import Svg, { Ellipse, Path } from 'react-native-svg';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/contexts/ThemeContext';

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

/** Back to front: trousers under the top, jacket over both, bag in the hand. */
const ORDER: Zone[] = ['bottom', 'top', 'shoes', 'layer', 'extras'];

/**
 * The wardrobe's model: a plain figure that wears whatever the outfit beside
 * it holds. A part with a piece in it is coloured in; everything else is the
 * bare figure. Nothing on it to tap: the list beside it does the swapping.
 *
 * It's a diagram, not a photo-fit: it shows *which* kinds of piece a wardrobe
 * has and how they stack up, and never pretends to show the clothes
 * themselves — the photos beside it do that.
 */
export function Mannequin({
  width,
  worn,
  dress,
}: {
  width: number;
  /** Which parts have a piece on them. */
  worn: Record<Zone, boolean>;
  /** The top is a dress (or a jumpsuit): draw it full length, over the legs. */
  dress: boolean;
}) {
  const { c } = useTheme();
  const height = mannequinHeight(width);

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} aria-hidden>
      <FigureBody shadow={c.bgSunk} />
      {ORDER.map((zone) => {
        if (!worn[zone]) return null;
        // A dress hides whatever's on the legs; the top slot draws it.
        if (zone === 'bottom' && dress && worn.top) return null;
        return GARMENTS[zone === 'top' && dress ? 'dress' : zone].map((g) => (
          <Path key={zone + g.d} d={g.d} fill={g.open ? 'none' : c.accentSoft} stroke={Brand.red} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ));
      })}
    </Svg>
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
