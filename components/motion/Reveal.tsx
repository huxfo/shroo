import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { Dur, Ease } from '@/constants/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useHydrated } from '@/hooks/useResponsive';

/**
 * Fades and lifts its children into place the first time they scroll into
 * view — the "moving parts" of the long pages (home, shop, product).
 *
 * Website only, and done straight on the DOM node rather than through React
 * state: a page can hold dozens of these, and none of them should cost a
 * re-render to appear. One shared `IntersectionObserver` watches them all.
 *
 *   - In the app, and with "reduce motion" on, it's a plain `View`.
 *   - Content that was already in the pre-rendered HTML and is on screen when
 *     the page wakes up is left alone — hiding it just to fade it back in
 *     would be a flash, not an entrance. Only what's below the fold is armed.
 *   - Once revealed it cleans up after itself (no leftover transform), so it
 *     never interferes with sticky / fixed children or later hover effects.
 */
export function Reveal({
  children,
  delay = 0,
  y = 26,
  style,
}: {
  children: ReactNode;
  /** ms to wait after it enters view — stagger siblings with `stagger(i)`. */
  delay?: number;
  /** How far below its resting place it starts, in px. */
  y?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<View>(null);
  const reduced = useReducedMotion();
  // Whether this element first rendered while the page was still hydrating
  // (so it's in the static HTML and may already be visible).
  const hydrated = useHydrated();
  const [bornHydrated] = useState(hydrated);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || reduced) return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    if (!bornHydrated && node.getBoundingClientRect().top < window.innerHeight) return;
    return arm(node, delay, y);
  }, [reduced, delay, y, bornHydrated]);

  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
}

/** What to do when each watched element arrives on screen. */
const waiting = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | null = null;

function shared(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        waiting.get(entry.target)?.();
        waiting.delete(entry.target);
        observer?.unobserve(entry.target);
      }
    },
    // A little before the very bottom edge, so it's moving as you notice it.
    { rootMargin: '0px 0px -6% 0px', threshold: 0.01 },
  );
  return observer;
}

/** Hide `node`, and bring it in when it scrolls into view. Returns the undo. */
function arm(node: HTMLElement, delay: number, y: number): () => void {
  const st = node.style;
  const clear = () => {
    st.opacity = '';
    st.transform = '';
    st.transition = '';
    st.willChange = '';
  };
  st.opacity = '0';
  st.transform = `translate3d(0, ${y}px, 0)`;
  st.willChange = 'opacity, transform';

  let done: ReturnType<typeof setTimeout> | undefined;
  waiting.set(node, () => {
    st.transition = `opacity ${Dur.reveal}ms ${Ease.out} ${delay}ms, transform ${Dur.reveal}ms ${Ease.out} ${delay}ms`;
    st.opacity = '1';
    st.transform = 'translate3d(0, 0, 0)';
    done = setTimeout(clear, Dur.reveal + delay + 80);
  });
  shared().observe(node);

  return () => {
    if (done) clearTimeout(done);
    waiting.delete(node);
    observer?.unobserve(node);
    clear();
  };
}
