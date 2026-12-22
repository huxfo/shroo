import { Platform } from 'react-native';

/**
 * Shroo's palette is two colours, straight from the logo: the logo's tomato red
 * `#C8242B` for the app chrome (top bar, tabs, buttons) and a clean off-white
 * `#F4F1EC` for everything you scroll. No yellow anywhere.
 */
export type Palette = {
  bg: string;
  bgSunk: string;
  card: string;
  card2: string;
  text: string;
  textDim: string;
  textFaint: string;
  line: string;
  lineStrong: string;
  primary: string;
  onPrimary: string;
  accentSoft: string;
  accent: string;
  positive: string;
  brandMark: string;
  scrim: string;
};

export const light: Palette = {
  bg: '#F4F1EC', // clean off-white — the scroll surface
  bgSunk: '#EAE6DE',
  card: '#FFFFFF',
  card2: '#F4F1EC',
  text: '#1E1B18',
  textDim: '#6B645D', // 5.2:1 on bg
  textFaint: '#7E7466', // 4.1:1 on bg / 4.6:1 on card — was #A39B90 (2.4:1, failed AA)
  line: 'rgba(30,27,24,0.10)',
  lineStrong: 'rgba(30,27,24,0.28)',
  primary: '#C8242B', // exact logo red
  onPrimary: '#FBF3E7',
  accentSoft: '#F5E1DF', // pale red wash (was the yellow accent)
  accent: '#C8242B',
  positive: '#2E7D57',
  brandMark: '#C8242B',
  scrim: 'rgba(20,10,10,0.5)',
};

// Light-only app — `dark` is kept for the Palette shape only.
export const dark: Palette = {
  bg: '#1E1B18',
  bgSunk: '#141210',
  card: '#2A2622',
  card2: '#332E29',
  text: '#F4F1EC',
  textDim: '#C4BCB1',
  textFaint: '#8A8177',
  line: 'rgba(244,241,236,0.14)',
  lineStrong: 'rgba(244,241,236,0.26)',
  primary: '#E1544E',
  onPrimary: '#1E1B18',
  accentSoft: '#3A211F',
  accent: '#E1544E',
  positive: '#7BD3A4',
  brandMark: '#E1544E',
  scrim: 'rgba(10,6,6,0.55)',
};

export const PALETTES = { light, dark } as const;
export type ThemeMode = keyof typeof PALETTES;

export const Colors = {
  ...dark,
  green: '#C8242B',
  greenDeep: '#190805',
  greenSoft: dark.accentSoft,
  greenDark: '#190805',
  paper: dark.bg,
  surface: dark.card,
  cream: '#F4F1EC',
  ink: dark.onPrimary,
  inkSoft: dark.textDim,
  inkFaint: dark.textFaint,
  border: dark.line,
  gold: dark.accent,
  mint: dark.positive,
  white: '#FFFFFF',
  elevated: dark.card,
  elevated2: dark.card2,
  bgDeep: dark.bgSunk,
  brandGreen: dark.brandMark,
} as const;

/**
 * Shroo's own colours, straight from the logo — the red and the off-white.
 * Fixed in every theme (they're the brand, not UI tokens). Used where the
 * site sets its tone: the logo bar, the shop strips and buttons, the
 * Manchester section, the footer, selected chips.
 */
export const Brand = {
  red: '#C8242B',
  offWhite: '#F7F3EC',
  /** Off-white at lower contrast, for secondary text on red. */
  offWhiteDim: 'rgba(247,243,236,0.8)',
  ink: '#141210',
} as const;

/**
 * Futura for every piece of text but the logo and the biggest titles (those
 * are Noot — see `Fonts.logo` below).
 *
 * Futura isn't free to bundle, so the app never ships it — it uses the copy
 * Apple builds into every Mac, iPhone and iPad, and falls back to Jost, a free
 * (SIL OFL) typeface drawn after Futura, everywhere else:
 *   - iOS: the system's own Futura faces, by PostScript name.
 *   - Android: Jost, loaded in `app/_layout.tsx`.
 *   - Web: `@font-face` families declared in `app/+html.tsx`, each trying the
 *     visitor's local Futura first and downloading Jost from `public/fonts/`
 *     only if it isn't there.
 * Apple's Futura comes in Medium and Bold only, so the old six-step scale
 * collapses to three: Medium for body text, a semibold step (Bold on Apple,
 * Jost SemiBold elsewhere) and Bold. The token names are kept from the old
 * Chango/Fraunces/Inter split so no call site had to change.
 */
const FUTURA = Platform.select({
  ios: { medium: 'Futura-Medium', semi: 'Futura-Bold', bold: 'Futura-Bold' },
  android: { medium: 'Jost_500Medium', semi: 'Jost_600SemiBold', bold: 'Jost_700Bold' },
  default: { medium: 'ShrooFutura-Medium', semi: 'ShrooFutura-Semi', bold: 'ShrooFutura-Bold' },
});

/**
 * Noot — the cut-paper face the Shroo logo is set in (Amos Jerbi, SIL OFL).
 * Used large and sparingly, for the logo itself and the site's biggest
 * titles and numerals; never for product names, prices or anything to be
 * read at length. It only has the basic Latin letters, digits and plain
 * punctuation (no "£", "·", curly quotes or accents), so the website's
 * family falls back to Futura for anything else.
 */
const NOOT = Platform.select({ web: "Noot, 'ShrooFutura-Bold', sans-serif", default: 'Noot' });

export const Fonts = {
  /** The logo's own face — big titles only. */
  logo: NOOT,
  // Big titles + section headers (was Chango).
  display: FUTURA.bold,
  serif: FUTURA.bold,
  displayBold: FUTURA.bold,
  displayMedium: FUTURA.bold,
  // Medium headings & product names (was Fraunces).
  serifMedium: FUTURA.semi,
  serifRegular: FUTURA.medium,
  // Everything else (was Inter).
  sans: FUTURA.medium,
  sansMedium: FUTURA.medium,
  sansSemi: FUTURA.semi,
  sansBold: FUTURA.bold,
  body: FUTURA.medium,
  bodyMedium: FUTURA.medium,
  bodyBold: FUTURA.semi,
  bodyExtraBold: FUTURA.bold,
} as const;

/**
 * The only three text sizes on Shroo, each double the one before (Sam, Dec
 * 2026). Tell things apart with weight, colour and capitals, not a new size.
 *   - small: everything you read — names, prices on tiles, buttons, labels;
 *   - medium: section headings, a piece's name and price on its own page;
 *   - large: page titles and big numerals.
 * Two things sit outside it because they're drawn marks, not text to read: the
 * Shroo wordmark and the initials in a shop's round badge.
 * `__tests__/web/textSizes.test.ts` fails if any other size is used.
 */
export const TextSize = { small: 14, medium: 28, large: 56 } as const;
export type TextSizeValue = (typeof TextSize)[keyof typeof TextSize];

/**
 * Cap Dynamic Type / font-scale growth on compact chrome (buttons, chips, tab
 * labels, price pills) so a fixed-height control doesn't clip its text. Body
 * copy — product names, bios, notes, reviews — is left uncapped and scales fully.
 */
export const MAX_CHROME_FONT_SCALE = 1.4;

