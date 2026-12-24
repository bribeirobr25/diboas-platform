/**
 * The Learn hub's card for the gold timeline: it links to the page, its title is an h3 under the section's h2, and its
 * title and body are the page's own texts in every language (copied into `learn` so /learn stays light).
 *
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({ locale: 'en', formatMessage: ({ id }: { id: string }) => id }),
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { GoldHistoryCard } from '../GoldHistoryCard';

const read = (locale: string, ns: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../../../../../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );

describe('Learn hub card for the gold timeline', () => {
  it('should link to the page with an h3 title', () => {
    render(<GoldHistoryCard />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/learn/gold-history');
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('learn.goldHistory.title');
  });

  it.each(SUPPORTED_LOCALES)('should repeat the page title and description in %s', (locale) => {
    const card = read(locale, 'learn').goldHistory;
    const { page } = read(locale, 'gold-history');
    expect(card.title).toBe(page.title);
    expect(card.body).toBe(page.description);
    expect(card.kicker && card.cta).toBeTruthy();
  });
});
