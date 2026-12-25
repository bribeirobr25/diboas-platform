/**
 * The interface texts every story timeline shares (`story-timeline`): the same labels in every language, as approved
 * with the gold timeline (docs #392), translated, and with the honest words about drawings and advice in place.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { ADVICE, HOUSE_STYLE } from './textRules';

type Texts = Record<string, string>;
const texts = (locale: string): { formats: Texts; ui: Texts } =>
  JSON.parse(
    readFileSync(
      path.resolve(
        __dirname,
        `../../../../../../packages/i18n/translations/${locale}/story-timeline.json`
      ),
      'utf8'
    )
  );
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** Fingerprints of the approved texts. A changed word changes one on purpose. */
const APPROVED: Record<string, Record<string, string>> = {
  en: { formats: '9ffe964f9b188312', ui: '7b6d4ff31048a103' },
  'pt-BR': { formats: 'e234c37425ad219e', ui: 'a25b7153c1424232' },
  es: { formats: '6aa7674b99ded54e', ui: 'a241dd6912da5957' },
  de: { formats: '5178f271481530c5', ui: '04a05eb4703d44c2' },
};
/** Patterns that are rightly the same as in English. */
const SAME = ['approxYear', 'credit'];
const placeholders = (text: string) => (text.match(/\{\w+/g) ?? []).sort();
/** "Not financial advice" and "not a historical image", as approved per language. */
const HONEST: Record<string, [disclaimer: string, drawing: string]> = {
  en: ['not financial advice', 'not a historical image'],
  'pt-BR': ['não orientação financeira', 'não é uma imagem histórica'],
  es: ['no asesoramiento financiero', 'no es una imagen histórica'],
  de: ['keine Finanzberatung', 'keine historische Aufnahme'],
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

  it('should say that drawings are not historical and that nothing here is advice', () => {
    const [disclaimer, drawing] = HONEST[locale];
    expect(ui.disclaimer).toContain(disclaimer);
    expect(ui.illustration).toContain(drawing);
  });
});
