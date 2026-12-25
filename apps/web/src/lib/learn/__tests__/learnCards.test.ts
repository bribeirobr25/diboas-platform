/**
 * The cards of the three timelines repeat their pages' own title and description in every language. They are copied into
 * `learn`, so this fails the moment a sync of Bitcoin's texts changes one side. (The articles' cards:
 * storyRegistration.test.ts.) And the footer's Learn entry has the header menu's name and leads to the start page.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { B2C_FOOTER_NAV } from '@/config/landing-b2c';

const read = (locale: string, ns: string) =>
  JSON.parse(
    readFileSync(
      path.resolve(__dirname, `../../../../../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );

describe.each(SUPPORTED_LOCALES)('Learn texts in %s', (l) => {
  it.each([
    ['bitcoinHistory', 'btc-history-ui'],
    ['goldHistory', 'gold-history'],
    ['paymentHistory', 'payment-history'],
    ['financialCrises', 'financial-crises'],
  ])('should repeat the page title and description on the card of %s', (card, ns) => {
    const { title, body, kicker } = read(l, 'learn')[card];
    const { page } = read(l, ns);
    expect([title, body]).toEqual([page.title, page.description]);
    expect(kicker).toBeTruthy();
  });

  it('should have one name for Learn, in the header and the footer', () => {
    const name = { en: 'Learn', 'pt-BR': 'Aprender', es: 'Aprender', de: 'Lernen' }[l];
    expect(read(l, 'common').navigation.landing.learn).toBe(name);
    expect(read(l, 'landing-b2c').footer.nav.learn).toBe(name);
  });
});

it('should lead from the footer to the start page', () => {
  expect(B2C_FOOTER_NAV.find((item) => item.id === 'learn')?.href).toBe('/learn');
});
