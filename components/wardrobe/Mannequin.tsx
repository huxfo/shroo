import { Ellipse, Path } from 'react-native-svg';

// The figure is drawn on a 220 × 500 sheet and scaled to whatever width it's given.
export const SHEET_W = 220;
export const SHEET_H = 500;

/** The figure's own colour — a shade down from the page. */
const SKIN = '#E4DED3';

/** The bare figure, to go inside an `Svg` on the 220 × 500 sheet — the fit page's measuring guide. */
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
