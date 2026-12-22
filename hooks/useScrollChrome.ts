import { useEffect, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

/** How far down the page before the bar counts as "scrolled". */
const SETTLE_AT = 24;

/**
 * Lets the top bar react to the page scrolling beneath it — website only.
 *
 * The site doesn't scroll the browser window; each screen scrolls its own
 * list. So this listens for *any* scroll on the page (scroll events don't
 * bubble, hence the capture phase), keeps the ones from a tall, vertical
 * scroller on this bar's own screen, and reports two things:
 *
 *   - `progress`, 0–1: how far through the page you are — drawn as the red
 *     line growing along the bottom of the bar;
 *   - `scrolled`: whether you've left the top — the bar tucks its logo in and
 *     picks up a shadow;
 *   - `top`: how many px that is (left out when the page underneath changes).
 *
 * Both are written straight onto the DOM (`apply`), once per frame, with no
 * React state: a scroll must never cost a re-render of the header. `resetKey`
 * (the path) puts everything back when the page underneath changes.
 */
export function useScrollChrome(bar: RefObject<View | null>, apply: (progress: number, scrolled: boolean, top?: number) => void, resetKey: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = bar.current as unknown as HTMLElement | null;
    if (!node) return;
    apply(0, false);

    let frame = 0;
    let target: HTMLElement | null = null;
    const flush = () => {
      frame = 0;
      if (!target) return;
      const room = target.scrollHeight - target.clientHeight;
      apply(room > 0 ? Math.min(1, Math.max(0, target.scrollTop / room)) : 0, target.scrollTop > SETTLE_AT, target.scrollTop);
    };
    const onScroll = (e: Event) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      // Sideways rails and small inner lists aren't "the page".
      if (t.clientHeight < window.innerHeight * 0.5 || t.scrollHeight - t.clientHeight < 80) return;
      // A bar that's hidden (its screen is underneath another), or a scroller on someone else's screen.
      if (node.offsetParent === null || !node.parentElement?.contains(t)) return;
      target = t;
      frame ||= requestAnimationFrame(flush);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, [bar, apply, resetKey]);
}
