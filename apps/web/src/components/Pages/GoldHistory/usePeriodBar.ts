'use client';
/**
 * The sideways-scrolling bar of periods: it keeps the chosen name in sight (the page itself never moves) and marks which
 * edges hide something, so that the style can fade them: whole names inside a closed frame look like all there is.
 * Written on the element, not in state: scrolling renders nothing.
 */
import { useCallback, useEffect, useRef } from 'react';

export function usePeriodBar(period: string) {
  const bar = useRef<HTMLElement>(null);
  const placed = useRef(0);
  const centre = useCallback(() => {
    const el = bar.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!el || !active) return;
    el.scrollLeft = active.offsetLeft - el.offsetLeft - el.clientWidth / 2 + active.clientWidth / 2;
    placed.current = el.scrollLeft;
  }, []);
  useEffect(centre, [centre, period]);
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
    // The letters get their final width when the font has arrived. A bar the reader has moved meanwhile stays.
    document.fonts?.ready.then(() => {
      if (!live) return;
      if (el.scrollLeft === placed.current) centre();
      mark();
    });
    el.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark);
    return () => {
      live = false;
      el.removeEventListener('scroll', mark);
      window.removeEventListener('resize', mark);
    };
  }, [centre]);
  return bar;
}
