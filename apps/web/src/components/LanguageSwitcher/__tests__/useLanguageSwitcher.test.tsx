/**
 * A change of language keeps the address, except the words of a Learn search: they are in the old language.
 *
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push }),
}));

import { useLanguageSwitcher } from '../useLanguageSwitcher';

afterEach(() => push.mockClear());

it.each([
  ['/en/learn?q=interest&topic=debt', '/de/learn?topic=debt'],
  ['/en/learn?q=gold', '/de/learn'],
  ['/en/tools?view=resources', '/de/tools?view=resources'],
  ['/en/tools/money-jobs?for=business&ref=REF1', '/de/tools/money-jobs?for=business&ref=REF1'],
  ['/en', '/de'],
])('should lead from %s to %s', (from, to) => {
  window.history.replaceState(null, '', from);
  renderHook(() => useLanguageSwitcher()).result.current.switchLocale('de');
  expect(push.mock.calls).toEqual([[to]]);
});
