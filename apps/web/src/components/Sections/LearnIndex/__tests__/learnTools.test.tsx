/**
 * The Learn page's three tool cards open the tool they name.
 *
 * @vitest-environment happy-dom
 */
import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({ locale: 'en', formatMessage: ({ id }: { id: string }) => id }),
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { LearnTools } from '../LearnTools';

it('should link each card, and the last link to every tool', () => {
  render(<LearnTools />);
  const links = screen
    .getAllByRole('link')
    .map((a) => [a.textContent?.match(/tools\.(\w+)/)?.[1], a.getAttribute('href')]);
  expect(links).toEqual([
    ['goal', '/tools/goal-savings'],
    ['compound', '/tools/compound-interest'],
    ['jobs', '/tools/money-jobs'],
    ['all', '/tools'],
  ]);
});
