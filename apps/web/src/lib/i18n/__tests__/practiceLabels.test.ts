/**
 * ⛑ RETIRED-SURFACES-1 guard 5 · the labels that open the Practice app (plan P13, D4; P19 B1).
 *
 * The website's header button says "App" in all four locales (founder, 2026-12-16:
 * DR-2026-12-16-site-header-home-footer-founder-decisions answer 2, which narrows F-R4 for the
 * website's header and hero buttons). Its key `common.navigation.app` replaced
 * `common.navigation.tryPractice`, which replaced the demo's two keys. Everywhere else
 * "Practice" stays the public name: the landing tool CTA's key is `toolCtas.practice`, and the
 * English wedge says "Try it in Practice".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const TRANSLATIONS = join(__dirname, '../../../../../../packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

const read = (locale: string, file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, file), 'utf8')) as Record<string, unknown>;

const at = (obj: Record<string, unknown>, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);

describe('the labels that open Practice (P13 · D4 · P19 B1)', () => {
  it.each(LOCALES)('should label the navigation CTA "App" in %s', (locale) => {
    const common = read(locale, 'common.json');
    expect(at(common, 'navigation.app')).toBe('App');
    expect(at(common, 'navigation.tryPractice')).toBeUndefined();
    // The header's retired link labels (P19 B1) stay retired in every locale.
    expect(at(common, 'navigation.landing.adelaideDaily')).toBeUndefined();
    expect(at(common, 'navigation.landing.market')).toBeTruthy();
    expect(at(common, 'navigation.landing.btcHistory')).toBeTruthy();
    // One play-money line for every App button's note (the landing heroes), in every locale.
    expect(at(common, 'navigation.appPlayMoney')).toBeTruthy();
    expect(at(common, 'navigation.landing.tryDemo')).toBeUndefined();
    expect(at(common, 'navigation.actions.demo')).toBeUndefined();
  });

  it.each(LOCALES)('should keep the play-money CTA under its Practice key in %s', (locale) => {
    const landing = read(locale, 'landing-b2c.json');
    expect(String(at(landing, 'toolCtas.practice') ?? '')).not.toBe('');
    expect(at(landing, 'toolCtas.demo')).toBeUndefined();
    expect(at(landing, 'demo')).toBeUndefined();
    expect(at(landing, 'draper.demo')).toBeUndefined();
    expect(at(landing, 'ptbr.demo')).toBeUndefined();
  });

  it('should word the English wedge for Practice', () => {
    expect(at(read('en', 'landing-b2c.json'), 'wedge.cta')).toBe('Try it in Practice');
  });
});
