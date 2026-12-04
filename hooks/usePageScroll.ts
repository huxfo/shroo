import { useEffect, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

/**
 * Tells something on a screen how far that screen has scrolled — website
 * only, once per frame, with no React state (the caller writes straight to
 * the DOM in `apply`).
 *
 * The site doesn't scroll the browser window; each screen scrolls its own
 * list. So this listens for *any* scroll on the page (scroll events don't
 * bubble, hence the capture phase) and keeps the ones from a tall, vertical
 * scroller inside `scope` — the element whose subtree holds the page.
 *
 *   - `top`: px scrolled from the top;
 *   - `room`: px left to scroll before the bottom.
 *
 * `resetKey` re-arms it (and re-applies the top-of-page state) when what's
 * underneath changes.
 */
export function usePageScroll(scope: RefObject<View | null>, apply: (top: number, room: number) => void, resetKey?: string | number | boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = scope.current as unknown as HTMLElement | null;
    if (!node) return;
    apply(0, Number.POSITIVE_INFINITY);

    let frame = 0;
    let target: HTMLElement | null = null;
    const flush = () => {
      frame = 0;
      if (!target) return;
      apply(target.scrollTop, Math.max(0, target.scrollHeight - target.clientHeight - target.scrollTop));
    };
    const onScroll = (e: Event) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      // Sideways rails and small inner lists aren't "the page".
      if (t.clientHeight < window.innerHeight * 0.5 || t.scrollHeight - t.clientHeight < 80) return;
      // A screen that's hidden under another, or a scroller that isn't ours.
      if (node.offsetParent === null || !node.contains(t)) return;
      target = t;
      frame ||= requestAnimationFrame(flush);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scope, apply, resetKey]);
}
