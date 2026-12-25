'use client';
/**
 * Marks the stage while the page is enlarged (`data-zoomed`): one finger then moves the page, not the story. Used by
 * both timelines; absent `visualViewport` leaves the stage as it is (R-9).
 */
import { useEffect, type RefObject } from 'react';

export function useZoomedMark(stage: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const mark = () => stage.current?.toggleAttribute('data-zoomed', view.scale > 1.01);
    mark();
    view.addEventListener('resize', mark);
    return () => view.removeEventListener('resize', mark);
  }, [stage]);
}
