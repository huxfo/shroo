import { Platform } from 'react-native';

/**
 * Motion tokens — one set of timings and curves for every moving part, so the
 * site feels like one thing rather than a pile of separate animations.
 *
 * Everything here is CSS under the hood and therefore website-only:
 * react-native-web understands `transition*` / `animation*` style props, the
 * phone app doesn't, so `web()` hands them over on the web and drops them
 * everywhere else. The app keeps the same layouts, just without the movement.
 *
 * Reduced motion: `app/+html.tsx` switches every CSS transition and animation
 * off under `prefers-reduced-motion`, and the JS-driven pieces
 * (`components/motion/*`) check `useReducedMotion()` themselves.
 */

/** Durations in ms. `fast` for presses, `base` for hovers, `slow` for panels, `reveal` for scroll-ins. */
export const Dur = { fast: 140, base: 240, slow: 420, reveal: 760 } as const;

export const Ease = {
  /** Quick out of the gate, long soft landing — hovers, reveals, panels sliding in. */
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Symmetric — things that travel and come back (tickers, toggles). */
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** A touch of overshoot — save buttons, badges, anything that should feel pressed. */
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

/** The CSS-only style props react-native-web accepts and React Native's types don't know. */
export type WebStyle = {
  transitionProperty?: string;
  transitionDuration?: string;
  transitionTimingFunction?: string;
  transitionDelay?: string;
  animationKeyframes?: Record<string, Record<string, string | number>> | Record<string, Record<string, string | number>>[];
  animationDuration?: string;
  animationTimingFunction?: string;
  animationDelay?: string;
  animationIterationCount?: number | 'infinite';
  animationDirection?: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
  animationFillMode?: 'none' | 'forwards' | 'backwards' | 'both';
  animationPlayState?: 'running' | 'paused';
  willChange?: string;
  backdropFilter?: string;
  WebkitBackdropFilter?: string;
  scrollSnapType?: string;
  scrollSnapAlign?: string;
  scrollPaddingLeft?: number;
  scrollPaddingRight?: number;
  scrollbarWidth?: 'none' | 'thin' | 'auto';
  position?: 'sticky' | 'fixed';
  top?: number;
  backgroundImage?: string;
  backgroundSize?: string;
  textWrap?: 'balance' | 'pretty';
  outlineStyle?: string;
  outlineWidth?: number;
  outlineColor?: string;
  outlineOffset?: number;
  touchAction?: string;
  transformOrigin?: string;
  userSelect?: 'none' | 'text' | 'auto';
  cursor?: string;
  objectFit?: string;
  mixBlendMode?: string;
  clipPath?: string;
  filter?: string;
};

/**
 * What the helpers below hand back. To the type checker it's an empty style —
 * it adds nothing React Native knows about — so it spreads into a view's
 * style or a text's alike.
 */
export type MotionStyle = Record<never, never>;

/** Website-only style: passed through on the web, empty everywhere else. */
export function web(style: WebStyle): MotionStyle {
  return Platform.OS === 'web' ? style : {};
}

/**
 * "Animate these properties whenever they change" — the building block of
 * every hover and press effect. `properties` is a CSS list
 * (`'transform, opacity'`).
 */
export function transition(properties: string, ms: number = Dur.base, easing: string = Ease.out, delayMs = 0): MotionStyle {
  return web({
    transitionProperty: properties,
    transitionDuration: `${ms}ms`,
    transitionTimingFunction: easing,
    ...(delayMs ? { transitionDelay: `${delayMs}ms` } : null),
  });
}

/**
 * Play a one-off entrance when the element first appears (a menu dropping in,
 * a sheet rising). `from` is where it starts; it always ends at rest.
 */
export function enter(from: { opacity?: number; transform?: string }, ms: number = Dur.slow, delayMs = 0, easing: string = Ease.out): MotionStyle {
  return web({
    animationKeyframes: { from: from as Record<string, string | number>, to: { opacity: 1, transform: 'none' } },
    animationDuration: `${ms}ms`,
    animationTimingFunction: easing,
    animationFillMode: 'both',
    ...(delayMs ? { animationDelay: `${delayMs}ms` } : null),
  });
}

/** Stagger helper: the delay for the `i`th item of a group, capped so long lists don't drag. */
export const stagger = (i: number, step = 60, max = 420) => Math.min(i * step, max);

type Keyframes = Record<string, Record<string, string | number>>;

/**
 * Play a named little movement (`Moves` below) — once by default, or for ever.
 * Unlike `enter` it leaves nothing behind when it finishes, so it suits
 * things that react to a hover: the hanger swinging, the magnifier twitching.
 */
export function play(keyframes: Keyframes, ms: number = Dur.slow, easing: string = Ease.inOut, delayMs = 0, iterations: number | 'infinite' = 1): MotionStyle {
  return web({
    animationKeyframes: keyframes,
    animationDuration: `${ms}ms`,
    animationTimingFunction: easing,
    animationIterationCount: iterations,
    ...(delayMs ? { animationDelay: `${delayMs}ms` } : null),
  });
}

/** The site's small set of gestures — shared, so the same thing always moves the same way. */
export const Moves = {
  /** A hanger on a rail, knocked: swings from its hook and settles. */
  swing: {
    '0%': { transform: 'rotate(0deg)' },
    '25%': { transform: 'rotate(-14deg)' },
    '50%': { transform: 'rotate(10deg)' },
    '75%': { transform: 'rotate(-5deg)' },
    '100%': { transform: 'rotate(0deg)' },
  },
  /** A quick look around — the magnifying glass. */
  peek: {
    '0%': { transform: 'translate(0,0) rotate(0deg)' },
    '35%': { transform: 'translate(-2px,-2px) rotate(-12deg) scale(1.08)' },
    '70%': { transform: 'translate(2px,1px) rotate(8deg) scale(1.04)' },
    '100%': { transform: 'translate(0,0) rotate(0deg)' },
  },
  /** A small hop on the spot. */
  hop: {
    '0%': { transform: 'translateY(0)' },
    '40%': { transform: 'translateY(-5px)' },
    '70%': { transform: 'translateY(1px)' },
    '100%': { transform: 'translateY(0)' },
  },
  /** A pop — something was added or counted. */
  pop: {
    '0%': { transform: 'scale(1)' },
    '40%': { transform: 'scale(1.28)' },
    '100%': { transform: 'scale(1)' },
  },
  /** Drifting up and down for ever — a "scroll" cue, a floating card. */
  float: {
    '0%': { transform: 'translateY(0)' },
    '50%': { transform: 'translateY(-8px)' },
    '100%': { transform: 'translateY(0)' },
  },
  /** A ring that spreads and fades — "this is live", "tap here". */
  ping: {
    '0%': { transform: 'scale(1)', opacity: 0.55 },
    '100%': { transform: 'scale(2.4)', opacity: 0 },
  },
} as const satisfies Record<string, Keyframes>;
