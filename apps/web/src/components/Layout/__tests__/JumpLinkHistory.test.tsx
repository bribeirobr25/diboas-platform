/**
 * An address entry made by a plain in-page link is handed to Next's router (register 5.1176). That Back then shows the
 * right page is checked in a browser: tests/e2e/jumpLinks.spec.ts.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JumpLinkHistory } from '../JumpLinkHistory';

const arrive = (state: unknown, signal = 'hashchange') => {
  window.history.replaceState(state, '', '/en/learn/money-objective#beat2');
  const write = vi.spyOn(window.history, 'replaceState');
  if (signal === 'click') document.body.click();
  else window.dispatchEvent(new Event(signal));
  return write;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('JumpLinkHistory', () => {
  it('should write an entry the router does not know once, with its own address', () => {
    render(<JumpLinkHistory />);
    const write = arrive(null);
    expect(write.mock.calls).toEqual([[null, '', '#beat2']]);
    expect(window.location.hash).toBe('#beat2');
  });

  it('should do so before a click is followed, for an entry that came without a signal', () => {
    render(<JumpLinkHistory />);
    let known = 0;
    const follow = () => (known = vi.mocked(window.history.replaceState).mock.calls.length);
    document.body.addEventListener('click', follow);
    expect(arrive(null, 'click').mock.calls).toEqual([[null, '', '#beat2']]);
    document.body.removeEventListener('click', follow);
    expect(known).toBe(1);
  });

  it('should not write again when the event of the jump comes after the click', () => {
    render(<JumpLinkHistory />);
    const write = arrive(null, 'click');
    window.dispatchEvent(new Event('hashchange'));
    expect(write).toHaveBeenCalledTimes(1);
    // The next jump is written again.
    window.dispatchEvent(new Event('hashchange'));
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("should leave the router's own entries alone", () => {
    render(<JumpLinkHistory />);
    expect(arrive({ __NA: true })).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(arrive({ __NA: true }, 'click')).not.toHaveBeenCalled();
  });

  it('should not break the page when the browser refuses the write', () => {
    render(<JumpLinkHistory />);
    window.history.replaceState(null, '', '/en/learn#x');
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new Error('too many writes');
    });
    expect(() => window.dispatchEvent(new Event('hashchange'))).not.toThrow();
  });

  it('should stop listening when it is removed', () => {
    render(<JumpLinkHistory />).unmount();
    expect(arrive(null)).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(arrive(null, 'click')).not.toHaveBeenCalled();
  });
});
