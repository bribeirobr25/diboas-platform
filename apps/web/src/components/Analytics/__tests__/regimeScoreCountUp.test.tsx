/**
 * 5.1163: the score never shows a number below zero while it counts up. On a slow device the first
 * animation frame can carry a time from before the start.
 *
 * @vitest-environment happy-dom
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RegimeScore } from '../RegimeScore';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RegimeScore count-up', () => {
  it('should start at zero, with an empty arc, when the first frame is older than the start', () => {
    let scrollIn = () => {};
    let asked: FrameRequestCallback | null = null;
    vi.stubGlobal('performance', { now: () => 1000 });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      asked = cb;
      return 1;
    });
    /** Runs the frame the component asked for; it has to ask again for the next one. */
    const frame = (time: number) => {
      const run = asked;
      asked = null;
      expect(run).not.toBeNull();
      act(() => run?.(time));
    };
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          scrollIn = () => cb([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      }
    );
    const { container } = render(
      <RegimeScore data={{ score: 2, max_score: 14, regime_code: 'HOSTILE' }} ariaLabel="Score" />
    );
    const gauge = () => ({
      text: container.textContent,
      pointer: container.querySelector('g')?.getAttribute('transform'),
      arc: container.querySelector('[stroke-dashoffset]')?.getAttribute('stroke-dashoffset'),
    });
    const final = gauge();
    act(() => scrollIn());
    const atStart = gauge();
    expect(atStart.text).not.toBe(final.text);
    expect(atStart.pointer).toBe('rotate(-90 200 200)');
    expect(Number(atStart.arc)).toBeCloseTo(Math.PI * 160); // the whole arc is hidden

    frame(200); // 800 ms before the start
    expect(gauge()).toEqual(atStart);

    frame(5000); // well past the end: it must not count too far
    expect(gauge()).toEqual(final);
    expect(asked).toBeNull(); // and it stops
  });
});
