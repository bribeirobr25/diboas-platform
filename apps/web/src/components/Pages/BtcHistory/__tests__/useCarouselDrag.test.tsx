// @vitest-environment happy-dom
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCarouselDrag } from '../useCarouselDrag';

const onStep = vi.fn();
function Stage({ zoomed }: { zoomed?: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const { handlers } = useCarouselDrag(stage, onStep);
  return (
    <div ref={stage} data-testid="stage" data-zoomed={zoomed ? '' : undefined} {...handlers} />
  );
}

const FINGER = { pointerId: 1, pointerType: 'touch', buttons: 1 };
/** One finger moves from (200, 200), as the browser reports it: first the pointer, then the touch. */
function swipe(dx: number, dy: number, { fingers = 1, zoomed = false } = {}) {
  const view = render(<Stage zoomed={zoomed} />);
  const stage = screen.getByTestId('stage');
  stage.setPointerCapture = vi.fn();
  fireEvent.pointerDown(stage, { ...FINGER, clientX: 200, clientY: 200 });
  fireEvent.pointerMove(stage, { ...FINGER, clientX: 200 + dx, clientY: 200 + dy });
  const touch = () => {
    const move = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: Array.from({ length: fingers }) });
    stage.dispatchEvent(move);
    return move.defaultPrevented;
  };
  return { stage, touch, unmount: view.unmount };
}

describe('the swipe on a timeline', () => {
  it('should be taken from the browser when it goes sideways, so that the next tap is not lost', () => {
    const { stage, touch } = swipe(-80, 5);
    expect(touch()).toBe(true);
    fireEvent.pointerUp(stage, { ...FINGER, buttons: 0, clientX: 120, clientY: 205 });
    expect(onStep).toHaveBeenCalledWith(1);
    // The finger has left: what moves next is not this swipe.
    expect(touch()).toBe(false);
  });

  it.each([
    ['goes up or down: the page scrolls', 5, -80, {}],
    ['has only begun', -6, 0, {}],
    ['has two fingers: they zoom', -80, 5, { fingers: 2 }],
    ['moves an enlarged page', -80, 5, { zoomed: true }],
  ])('should stay with the browser when it %s', (_, dx, dy, how) => {
    expect(swipe(dx, dy, how).touch()).toBe(false);
  });

  it('should leave no listener behind when the timeline goes', () => {
    const { touch, unmount } = swipe(-80, 5);
    unmount();
    expect(touch()).toBe(false);
  });
});
