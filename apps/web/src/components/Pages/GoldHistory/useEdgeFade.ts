'use client';
/**
 * Marks which edges of a sideways-scrolling bar hide something, so that the style can fade them: whole names inside a
 * closed frame look like all there is. Written on the element, not in state: scrolling renders nothing.
 */
import { useEffect, type RefObject } from 'react';

export function useEdgeFade(bar: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let live = true;
    const mark = () => {
      if (!live) return;
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      el.dataset.fade = start && end ? 'both' : start ? 'start' : end ? 'end' : 'none';
    };
    mark();
    // The letters get their final width when the font has arrived.
    document.fonts?.ready.then(mark);
    el.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark);
    return () => {
      live = false;
      el.removeEventListener('scroll', mark);
      window.removeEventListener('resize', mark);
    };
  }, [bar]);
}
