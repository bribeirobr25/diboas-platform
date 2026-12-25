/**
 * After the jump only the fragment leaves the address: a search or a filter stays.
 *
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ScrollToHash } from '../ScrollToHash';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('should jump to the part and keep the rest of the address', () => {
  window.history.replaceState(null, '', '/en/learn?topic=debt#stories');
  const { container } = render(
    <>
      <section id="stories" />
      <ScrollToHash />
    </>
  );
  const jump = vi.fn();
  container.querySelector('section')!.scrollIntoView = jump;
  vi.advanceTimersByTime(200);
  expect(jump).toHaveBeenCalledOnce();
  expect(window.location.pathname + window.location.search + window.location.hash).toBe(
    '/en/learn?topic=debt'
  );
});
