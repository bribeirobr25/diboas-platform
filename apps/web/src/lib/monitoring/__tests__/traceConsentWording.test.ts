/**
 * TRACE-CONSENT-1 · the minimum version and its wording ship together (P15 B1c, D-C4).
 *
 * Browser performance traces follow an analytics accept only from the banner version whose text
 * names performance measurement (`COOKIE_CONFIG.tracesConsentMinVersion`). It ships as `null`.
 * Whoever sets it (P17a-2) must ship, in all four locales, the banner sentence and the privacy
 * policy's Sentry sentence that name performance measurement, under the keys below. Renaming a
 * key means editing this guard: a visible, reviewable act. Rendering the keys is P17a-2's work.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COOKIE_CONFIG } from '@/config/env';

const TRANSLATIONS = resolve(__dirname, '../../../../../../packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/** Where the wording that names performance measurement must live. */
export const TRACE_WORDING_KEYS = [
  { file: 'common.json', key: 'cookieConsent.performanceMeasurement' },
  {
    file: 'legal/privacy.json',
    key: 'sections.whoWeShareWith.serviceProviders.performanceMeasurement',
  },
] as const;

type Read = (locale: string, file: string) => unknown;

const readJson: Read = (locale, file) =>
  JSON.parse(readFileSync(resolve(TRANSLATIONS, locale, file), 'utf8'));

const at = (tree: unknown, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      tree
    );

/** The wording that is missing for a minimum, as `locale file key`; empty when nothing is. */
export function missingTraceWording(minVersion: string | null, read: Read = readJson): string[] {
  if (minVersion === null) return [];
  return LOCALES.flatMap((locale) =>
    TRACE_WORDING_KEYS.filter(({ file, key }) => {
      const value = at(read(locale, file), key);
      return typeof value !== 'string' || value.trim() === '';
    }).map(({ file, key }) => `${locale} ${file} ${key}`)
  );
}

describe('TRACE-CONSENT-1 · the minimum and its wording', () => {
  it('should find the wording for the shipped minimum, in every locale', () => {
    expect(missingTraceWording(COOKIE_CONFIG.tracesConsentMinVersion)).toEqual([]);
  });

  it('should read the real translation files (the check is not blind)', () => {
    for (const locale of LOCALES) {
      expect(at(readJson(locale, 'common.json'), 'cookieConsent.message')).toEqual(
        expect.any(String)
      );
      expect(
        at(
          readJson(locale, 'legal/privacy.json'),
          'sections.whoWeShareWith.serviceProviders.content'
        )
      ).toEqual(expect.any(String));
    }
  });

  it('should report every missing key when a minimum is set without its wording', () => {
    expect(missingTraceWording('1.1')).toHaveLength(LOCALES.length * TRACE_WORDING_KEYS.length);
  });

  it('should pass a minimum whose wording exists everywhere, and fail one blank locale', () => {
    const withWording =
      (blank?: string): Read =>
      (locale, file) => {
        const value = locale === blank ? ' ' : 'names performance measurement';
        return file === 'common.json'
          ? { cookieConsent: { performanceMeasurement: value } }
          : {
              sections: { whoWeShareWith: { serviceProviders: { performanceMeasurement: value } } },
            };
      };
    expect(missingTraceWording('1.1', withWording())).toEqual([]);
    expect(missingTraceWording('1.1', withWording('de'))).toEqual([
      'de common.json cookieConsent.performanceMeasurement',
      'de legal/privacy.json sections.whoWeShareWith.serviceProviders.performanceMeasurement',
    ]);
  });
});
