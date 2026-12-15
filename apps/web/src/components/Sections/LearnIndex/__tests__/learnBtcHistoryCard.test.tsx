/**
 * P18 B3 (D-A13): the ways into "Bitcoin: The Human Story" from surfaces
 * visitors already use — the Learn hub card and the footer's Learn entry.
 *
 * - The card links to /learn/bitcoin-history and its title is an h2 (the hub's
 *   h1 is the hero; no level skipped).
 * - The card's title and body are copies of the page's own texts
 *   (`btc-history-ui` page.*), kept in `learn` so /learn never loads the
 *   timeline catalogues; this file fails the moment a sync changes one side.
 * - The footer's Learn entry goes to /learn under the header menu's own label,
 *   in every locale, so one destination keeps one name.
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { B2C_FOOTER_NAV } from '@/config/landing-b2c';
import { ROUTES } from '@/config/routes';

vi.mock('@diboas/i18n/client', () => ({
  useTranslation: () => ({ locale: 'en', formatMessage: ({ id }: { id: string }) => id }),
}));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({
    href,
    children,
    className,
  }: React.PropsWithChildren<{ href: string; className?: string; prefetch?: boolean }>) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { BtcHistoryCard } from '../BtcHistoryCard';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TRANSLATIONS = join(__dirname, '../../../../../../../packages/i18n/translations');
type Json = Record<string, unknown>;
const read = (locale: string, ns: string): Json =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${ns}.json`), 'utf8')) as Json;
const at = (obj: Json, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);

describe('Learn hub card for Bitcoin: The Human Story', () => {
  it('should link to the timeline page with an h2 title when rendered', () => {
    render(<BtcHistoryCard />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/learn/bitcoin-history');
    expect(ROUTES.LEARN_BITCOIN_HISTORY).toBe('/learn/bitcoin-history');
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.textContent).toBe('learn.bitcoinHistory.title');
    expect(screen.getByRole('region').getAttribute('aria-labelledby')).toBe(heading.id);
    for (const key of ['kicker', 'body', 'cta']) {
      expect(link.textContent).toContain(`learn.bitcoinHistory.${key}`);
    }
  });

  it.each(LOCALES)('should repeat the page title and description exactly in %s', (locale) => {
    const learn = read(locale, 'learn');
    const page = read(locale, 'btc-history-ui');
    expect(at(learn, 'bitcoinHistory.title')).toBe(at(page, 'page.title'));
    expect(at(learn, 'bitcoinHistory.body')).toBe(at(page, 'page.description'));
    for (const key of ['kicker', 'cta']) {
      const text = at(learn, `bitcoinHistory.${key}`);
      expect(typeof text === 'string' && text.trim().length > 0).toBe(true);
    }
  });
});

describe('Footer Learn entry', () => {
  it('should send the footer Learn entry to /learn', () => {
    const entry = B2C_FOOTER_NAV.find((item) => item.id === 'learn');
    expect(entry?.href).toBe(ROUTES.LEARN);
    expect(entry?.labelKey).toBe('landing-b2c.footer.nav.learn');
  });

  it.each(LOCALES)('should label it as the header menu does in %s', (locale) => {
    const label = at(read(locale, 'landing-b2c'), 'footer.nav.learn');
    expect(typeof label === 'string' && label.length > 0).toBe(true);
    expect(label).toBe(at(read(locale, 'common'), 'navigation.landing.learn'));
  });
});
