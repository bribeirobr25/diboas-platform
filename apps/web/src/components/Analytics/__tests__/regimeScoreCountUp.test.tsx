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
    let frame: FrameRequestCallback = () => {};
    vi.stubGlobal('performance', { now: () => 1000 });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frame = cb;
      return 1;
    });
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
      <RegimeScore
        data={{ score: 2, max_score: 14, regime_code: 'hostile' } as never}
        ariaLabel="Score"
      />
    );
    const text = () => container.textContent ?? '';
    const needle = () => container.querySelector('g')?.getAttribute('transform');
    const final = text();
    act(() => scrollIn());
    const atStart = text();
    expect(atStart).not.toBe(final);

    act(() => frame(200)); // 800 ms before the start
    expect(text()).toBe(atStart);
    expect(text()).not.toMatch(/[-\u2212]\d/);
    expect(needle()).toBe('rotate(-90 200 200)');

    act(() => frame(2400));
    expect(text()).toBe(final);
  });
});
