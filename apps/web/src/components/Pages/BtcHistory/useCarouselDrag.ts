'use client';
/**
 * Horizontal drag on the carousel stage: a drag past 65 px steps one story; vertical movement scrolls the page. The
 * pointer is captured during a drag and released on up, cancel or lost capture. The start point lives in a ref (R-5).
 */
import { useRef, useState, type PointerEvent } from 'react';

const START_PX = 10;
const STEP_PX = 65;
const FULL_DRAG_PX = 300;

export function useCarouselDrag(onStep: (direction: 1 | -1) => void) {
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const end = () => {
    start.current = null;
    setDrag(0);
  };
  const handlers = {
    onPointerDown(ev: PointerEvent<HTMLDivElement>) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      start.current = { x: ev.clientX, y: ev.clientY };
      moved.current = false;
    },
    onPointerMove(ev: PointerEvent<HTMLDivElement>) {
      if (!start.current) return;
      if (ev.buttons === 0) {
        moved.current = false;
        end();
        return;
      }
      const dx = ev.clientX - start.current.x;
      const dy = ev.clientY - start.current.y;
      if (Math.abs(dx) > START_PX && Math.abs(dx) > Math.abs(dy) * 1.4) {
        moved.current = true;
        ev.currentTarget.setPointerCapture(ev.pointerId);
        setDrag(Math.max(-1, Math.min(1, dx / FULL_DRAG_PX)));
      }
    },
    onPointerUp(ev: PointerEvent<HTMLDivElement>) {
      if (start.current && moved.current && Math.abs(ev.clientX - start.current.x) > STEP_PX)
        onStep(ev.clientX < start.current.x ? 1 : -1);
      end();
    },
    onPointerCancel: end,
    onLostPointerCapture(ev: PointerEvent<HTMLDivElement>) {
      if (ev.target === ev.currentTarget) end();
    },
    onKeyDown() {
      moved.current = false;
    },
  };
  /** Whether the click that ends a drag should be ignored (a keyboard "click" has detail 0 and never is). */
  const consumeDragClick = (detail: number) => {
    const dragged = moved.current && detail !== 0;
    moved.current = false;
    return dragged;
  };
  return { drag, handlers, consumeDragClick };
}
