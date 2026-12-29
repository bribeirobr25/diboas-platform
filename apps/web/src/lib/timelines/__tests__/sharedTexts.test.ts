/**
 * The interface texts every story timeline shares (`story-timeline`): the same labels in every language, as approved
 * with the gold timeline (docs #392), translated, and with the honest words about advice in place.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { ADVICE, HOUSE_STYLE } from './textRules';

type Texts = Record<string, string>;
const ROOT = path.resolve(__dirname, '../../../../../../packages/i18n/translations');
const texts = (locale: string): { formats: Texts; ui: Texts } =>
  JSON.parse(readFileSync(path.join(ROOT, locale, 'story-timeline.json'), 'utf8'));
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** Fingerprints of the approved texts. A changed word changes one on purpose. */
const APPROVED: Record<string, Record<string, string>> = {
  en: { formats: '9ffe964f9b188312', ui: '70fdd435221a46e7' },
  'pt-BR': { formats: 'e234c37425ad219e', ui: '96ffc174ccc3b120' },
  es: { formats: '6aa7674b99ded54e', ui: '54a80533c9246b69' },
  de: { formats: '5178f271481530c5', ui: '69ab6b9f736d8c9c' },
};
/** Patterns that are rightly the same as in English. */
const SAME = ['approxYear', 'credit'];
const placeholders = (text: string) => (text.match(/\{\w+/g) ?? []).sort();
/** "Not financial advice", as approved per language. */
const HONEST: Record<string, string> = {
  en: 'not financial advice',
  'pt-BR': 'não orientação financeira',
  es: 'no asesoramiento financiero',
  de: 'keine Finanzberatung',
};

describe.each(SUPPORTED_LOCALES)('shared timeline texts in %s', (locale) => {
  const { formats, ui } = texts(locale);
  const en = texts('en').ui;

  it('should stay as approved, with nothing beside the labels and the formats', () => {
    expect(Object.keys(texts(locale))).toEqual(['formats', 'ui']);
    expect({ formats: hash(formats), ui: hash(ui) }).toEqual(APPROVED[locale]);
  });

  it('should hold the same labels with the same places for numbers and names', () => {
    expect(Object.keys(ui)).toEqual(Object.keys(en));
    for (const [key, text] of Object.entries(ui)) {
      expect(text.trim(), key).not.toBe('');
      expect(placeholders(text), key).toEqual(placeholders(en[key]));
      expect(text, key).not.toMatch(HOUSE_STYLE);
      expect(text, key).not.toMatch(ADVICE);
    }
  });

  it('should be translated', () => {
    const same = Object.keys(ui).filter((key) => ui[key] === en[key] && !SAME.includes(key));
    expect(same).toEqual(locale === 'en' ? Object.keys(en).filter((k) => !SAME.includes(k)) : []);
  });

  it('should write numbers and dates the way the language does', () => {
    expect(new Date('2026-12-24T12:00:00Z').toLocaleDateString(formats.dateLocale)).toMatch(
      /^24[/.]12[/.]2026$/
    );
    expect((1234.5).toLocaleString(formats.numberLocale).slice(-2)).toBe(
      locale === 'en' ? '.5' : ',5'
    );
  });

  it("should say that nothing here is advice, and write the line under a picture in Bitcoin History's own words", () => {
    expect(ui.disclaimer).toContain(HONEST[locale]);
    // The founder, 2026-12-29: the line under a picture as Bitcoin History writes it (plan L25).
    const btc = JSON.parse(
      readFileSync(path.join(ROOT, locale, 'btc-history-ui.json'), 'utf8')
    ).credit;
    expect([ui.originalSource, ui.aiGenerated]).toEqual([btc.originalSource, btc.aiGenerated]);
    // "Public domain" in Bitcoin History's own words (btc-history-images), found in the visual check of PR 4b.
    expect(ui.licencePublicDomain).toBe(PUBLIC_DOMAIN[locale]);
    expect(ui).not.toHaveProperty('illustration');
  });
});

/** "Public domain" as Bitcoin History writes it in each language. */
const PUBLIC_DOMAIN: Record<string, string> = {
  en: 'Public domain',
  'pt-BR': 'Domínio público',
  es: 'Dominio público',
  de: 'Gemeinfrei',
};
