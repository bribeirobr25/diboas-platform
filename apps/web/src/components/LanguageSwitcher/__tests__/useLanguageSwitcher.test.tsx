/**
 * A change of language keeps the whole address: page, query and part of the page.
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
  ['/en/learn/gold-history#event-mali-gold-trade', '/de/learn/gold-history#event-mali-gold-trade'],
  ['/en/learn/payment-history#story-pix', '/de/learn/payment-history#story-pix'],
  ['/en/learn/financial-crises#story-svb', '/de/learn/financial-crises#story-svb'],
  ['/en/tools?view=resources', '/de/tools?view=resources'],
  ['/en/tools/money-jobs?for=business&ref=REF1#x', '/de/tools/money-jobs?for=business&ref=REF1#x'],
  ['/en', '/de'],
])('should lead from %s to %s', (from, to) => {
  window.history.replaceState(null, '', from);
  renderHook(() => useLanguageSwitcher()).result.current.switchLocale('de');
  expect(push.mock.calls).toEqual([[to]]);
});
