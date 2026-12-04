import type { ReactNode } from 'react';
import { Text } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Fonts } from '@/constants/theme';

/**
 * Shroo's icon set — one family of plain line symbols, drawn on a 24×24 grid
 * with the same round-ended stroke, so every control reads the same way
 * wherever it turns up: a magnifying glass searches, a hanger is the
 * wardrobe, a person is your profile, a bag is the shopping list. Coloured by
 * `color` the way an icon font is; `weight` is the stroke width.
 *
 * (These replace the earlier hand-drawn set. The export names are unchanged,
 * so nothing that used an icon had to learn a new one.)
 */
type IconProps = { size?: number; color: string; weight?: number };

function Icon({ size = 24, color, weight = 1.8, children }: IconProps & { children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </Svg>
  );
}

export function SearchIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Circle cx={10.8} cy={10.8} r={6.8} />
      <Path d="M16 16l4.6 4.6" />
    </Icon>
  );
}

/**
 * A clothes hanger — the wardrobe, and "save to wardrobe". `filled` colours
 * the body in (the saved state) instead of leaving it an outline.
 */
export function WardrobeIcon({ filled = false, ...p }: IconProps & { filled?: boolean }) {
  return (
    <Icon {...p}>
      <Path d="M9.9 5.4a2.1 2.1 0 1 1 3.3 1.7c-.8.5-1.2 1-1.2 1.8v.7" />
      <Path d="M12 9.6l8.3 5.7c1.1.8.6 2.5-.8 2.5h-15c-1.4 0-1.9-1.7-.8-2.5L12 9.6z" fill={filled ? p.color : 'none'} />
    </Icon>
  );
}

export function MenuIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M3.5 7h17M3.5 12h17M3.5 17h11" />
    </Icon>
  );
}

export function ProfileIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Circle cx={12} cy={8} r={3.7} />
      <Path d="M4.6 20.2c.8-3.8 3.7-5.9 7.4-5.9s6.6 2.1 7.4 5.9" />
    </Icon>
  );
}

/** A left-pointing arrow — every "go back" control. */
export function BackIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M19.5 12h-15M10.5 6l-6 6 6 6" />
    </Icon>
  );
}

/** A right-pointing arrow — "this goes somewhere". */
export function ArrowIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4.5 12h15M13.5 6l6 6-6 6" />
    </Icon>
  );
}

/** An arrow leaving a box — "this opens the shop's own site". */
export function ExternalIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M14 4.5h5.5V10M19.5 4.5l-8.5 8.5" />
      <Path d="M18 14v3.5a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H10" />
    </Icon>
  );
}

export function CloseIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  );
}

export function CheckIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M5 12.6l4.4 4.4L19 7.4" />
    </Icon>
  );
}

export function PlusIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function ChevronIcon({ direction = 'down', ...p }: IconProps & { direction?: 'down' | 'up' | 'left' | 'right' }) {
  const d = { down: 'M6 9.5l6 6 6-6', up: 'M6 14.5l6-6 6 6', left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6' }[direction];
  return (
    <Icon {...p}>
      <Path d={d} />
    </Icon>
  );
}

/** A shopping bag — the shopping list. */
export function BagIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M5.8 8.5h12.4l1 11.5H4.8l1-11.5z" />
      <Path d="M9 8.5V7.2a3 3 0 0 1 6 0v1.3" />
    </Icon>
  );
}

/** Two corners pulling apart — "see it bigger". */
export function ExpandIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M14 4.5h5.5V10M19.2 4.8l-5.7 5.7" />
      <Path d="M10 19.5H4.5V14M4.8 19.2l5.7-5.7" />
    </Icon>
  );
}

export function ShareIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 15V3.8M8 7.6l4-3.9 4 3.9" />
      <Path d="M5 12.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5" />
    </Icon>
  );
}

export function TrashIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5.5M14 11v5.5" />
    </Icon>
  );
}

/** An arrow curling back on itself — undo. */
export function UndoIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M8.5 5L4 9.5 8.5 14" />
      <Path d="M4 9.5h10.2a5.3 5.3 0 0 1 0 10.6H9" />
    </Icon>
  );
}

/** An arrow leaving one box for another — move this somewhere else. */
export function MoveIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M10.5 4.5h-6v15h15v-6" />
      <Path d="M13.5 4.5h6v6M19.5 4.5l-8.2 8.2" />
    </Icon>
  );
}

/** A tape-measure ruler — sizes and fit. */
export function RulerIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M3.5 15.8L15.8 3.5l4.7 4.7L8.2 20.5l-4.7-4.7z" />
      <Path d="M7.3 12l1.8 1.8M10.3 9l1.8 1.8M13.3 6l1.8 1.8" />
    </Icon>
  );
}

/** A four-point sparkle — "our pick", something chosen for you. */
export function SparkIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 3.5l1.9 5.4 5.6 2.1-5.6 2.1L12 18.5l-1.9-5.4L4.5 11l5.6-2.1L12 3.5z" />
      <Path d="M19 16.5v3M17.5 18h3" />
    </Icon>
  );
}

/** An "i" in a ring — a note worth reading. */
export function InfoIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Circle cx={12} cy={12} r={8.6} />
      <Path d="M12 11v5.2M12 7.7v.2" />
    </Icon>
  );
}

/** A warning triangle — something went wrong, or needs care. */
export function AlertIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 4.2l8.6 14.9H3.4L12 4.2z" />
      <Path d="M12 10v4.4M12 16.9v.2" />
    </Icon>
  );
}

/** A padlock — kept private, on this device. */
export function LockIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M6 10.5h12a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1z" />
      <Path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
    </Icon>
  );
}

/** A play triangle in a ring — this one has a video. */
export function PlayIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Circle cx={12} cy={12} r={8.6} />
      <Path d="M10.3 8.7l5 3.3-5 3.3V8.7z" />
    </Icon>
  );
}

/** An arrow into a tray — download, export. */
export function DownloadIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 4v11M7.5 10.8L12 15.3l4.5-4.5" />
      <Path d="M4.5 16.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2.5" />
    </Icon>
  );
}

/** A circling arrow — try again, re-check. */
export function RefreshIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" />
      <Path d="M19.8 4.2v4h-4" />
    </Icon>
  );
}

/** A cloud with a line through it — no connection. */
export function OfflineIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M7.5 18.5h9a4 4 0 0 0 1.3-7.8A5.8 5.8 0 0 0 9 7.3" />
      <Path d="M6.3 9.8a4.4 4.4 0 0 0 1.2 8.7" />
      <Path d="M4 4l16 16" />
    </Icon>
  );
}

/** Two sliders — filters and settings. */
export function TuneIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <Circle cx={15} cy={8} r={2} />
      <Circle cx={9} cy={16} r={2} />
    </Icon>
  );
}

/** A clock — recent, earlier. */
export function ClockIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Circle cx={12} cy={12} r={8.6} />
      <Path d="M12 7.3V12l3 2" />
    </Icon>
  );
}

/** A rising line — trending. */
export function TrendIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M3.5 16.5l5.5-5.5 3.5 3.5 7.5-7.5" />
      <Path d="M15.5 7h4.5v4.5" />
    </Icon>
  );
}

/** A shield with a tick — checked with the shop. */
export function VerifiedIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 3.2l7 2.7v5.3c0 4.3-2.8 7.9-7 9.6-4.2-1.7-7-5.3-7-9.6V5.9l7-2.7z" />
      <Path d="M8.8 12l2.2 2.2 4.2-4.4" />
    </Icon>
  );
}

/** Two crossing arrows — shuffle, "show me another". */
export function ShuffleIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M3 17.5h2.2c1.6 0 3-.8 3.9-2.1l4.3-6.8c.9-1.3 2.3-2.1 3.9-2.1H21" />
      <Path d="M3 6.5h2.2c1.6 0 3 .8 3.9 2.1l.5.8M21 17.5h-3.7c-1.6 0-3-.8-3.9-2.1l-.5-.8" />
      <Path d="M18.3 3.8L21 6.5l-2.7 2.7M18.3 14.8l2.7 2.7-2.7 2.7" />
    </Icon>
  );
}

/** A square of four — "show as a grid". */
export function GridIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" />
    </Icon>
  );
}

/** A pencil — edit. */
export function EditIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4.5 19.5l.9-4L16.2 4.7a1.7 1.7 0 0 1 2.4 0l.7.7a1.7 1.7 0 0 1 0 2.4L8.5 18.6l-4 .9zM14.5 6.5l3 3" />
    </Icon>
  );
}

/** A map pin — Manchester. */
export function PinIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M12 21s6.5-5.6 6.5-10.7a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z" />
      <Circle cx={12} cy={10.2} r={2.3} />
    </Icon>
  );
}

/** An envelope — write to us. */
export function MailIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M4.5 6.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
      <Path d="M4 7.6l8 5.9 8-5.9" />
    </Icon>
  );
}

/** Two sheets, one behind the other — copy this. */
export function CopyIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <Path d="M9.5 8.5h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
      <Path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" />
    </Icon>
  );
}

/**
 * "DEFINE YOUR STYLE" — Shroo's line, set in the logo's own face. Sized by
 * `height` (the cap height's line box); the width follows.
 */
export function DefineYourStyleLettering({ height = 18, color }: { height?: number; color: string }) {
  return (
    <Text style={{ fontFamily: Fonts.logo, fontSize: height, lineHeight: Math.round(height * 1.15), color }} accessibilityRole="text">
      DEFINE YOUR STYLE
    </Text>
  );
}
