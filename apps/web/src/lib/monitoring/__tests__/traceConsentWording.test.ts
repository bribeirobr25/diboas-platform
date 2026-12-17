/**
 * TRACE-CONSENT-1 · the minimum version and its wording ship together (P15 B1c, D-C4).
 *
 * Browser performance traces follow an analytics accept only from the banner version whose text
 * names performance measurement (`COOKIE_CONFIG.tracesConsentMinVersion`). It ships as `null`.
 * Whoever sets it (P17a-2) must ship, in all four locales, the banner sentence and the privacy
 * policy's Sentry sentence that name performance measurement, under the keys below, and render
 * them: the banner and the privacy policy page must read those keys. The minimum must also be a
 * NEW banner version: above `LAST_VERSION_WITHOUT_TRACE_WORDING`, so accepts given under the old
 * text never count, and no higher than the banner's current version (audits 2 and 3). Renaming a
 * key or a file means editing this guard: a visible, reviewable act.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COOKIE_CONFIG } from '@/config/env';
import { stripComments } from '@diboas/test-support';
import { compareVersions } from '../sentryTraceConsent';

const TRANSLATIONS = resolve(__dirname, '../../../../../../packages/i18n/translations');
const SRC = resolve(__dirname, '../../..');

/** The banner version whose text (and the privacy policy's) did not name performance measurement. */
export const LAST_VERSION_WITHOUT_TRACE_WORDING = '1.0';

/** Where each wording key must be rendered, as the id the source passes to its translator. */
export const TRACE_WORDING_RENDERERS = [
  {
    source: 'components/CookieConsent/CookieConsent.tsx',
    id: 'common.cookieConsent.performanceMeasurement',
  },
  {
    source: 'components/Legal/PrivacyPolicyContent.tsx',
    id: 'sections.whoWeShareWith.serviceProviders.performanceMeasurement',
  },
] as const;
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

type ReadSource = (path: string) => string;
const readSource: ReadSource = (path) =>
  stripComments(readFileSync(resolve(SRC, path), 'utf8'), path);

/**
 * What else is wrong with a minimum: it is not a new banner version, or a key is not rendered.
 * Empty for `null` (no browser trace leaves, so nothing has to be named).
 */
export function traceMinimumProblems(
  minVersion: string | null,
  consentVersion: string,
  read: ReadSource = readSource
): string[] {
  if (minVersion === null) return [];
  const problems: string[] = [];
  const aboveOld = compareVersions(minVersion, LAST_VERSION_WITHOUT_TRACE_WORDING);
  if (aboveOld === null || aboveOld <= 0) {
    problems.push(`minimum ${minVersion} is not above ${LAST_VERSION_WITHOUT_TRACE_WORDING}`);
  }
  const vsCurrent = compareVersions(minVersion, consentVersion);
  if (vsCurrent === null || vsCurrent > 0) {
    problems.push(`minimum ${minVersion} is above the banner's version ${consentVersion}`);
  }
  for (const { source, id } of TRACE_WORDING_RENDERERS) {
    if (!read(source).includes(`'${id}'`)) problems.push(`${source} does not render ${id}`);
  }
  return problems;
}

describe('TRACE-CONSENT-1 · the minimum and its wording', () => {
  it('should find the wording for the shipped minimum, in every locale', () => {
    expect(missingTraceWording(COOKIE_CONFIG.tracesConsentMinVersion)).toEqual([]);
  });

  it('should ship a minimum that is a new, rendered banner version (or none)', () => {
    expect(
      traceMinimumProblems(COOKIE_CONFIG.tracesConsentMinVersion, COOKIE_CONFIG.consentVersion)
    ).toEqual([]);
  });

  it('should read the real banner and privacy page (the check is not blind)', () => {
    expect(readSource(TRACE_WORDING_RENDERERS[0].source)).toContain(
      "'common.cookieConsent.message'"
    );
    expect(readSource(TRACE_WORDING_RENDERERS[1].source)).toContain(
      "'sections.whoWeShareWith.serviceProviders.content'"
    );
  });

  it.each([
    ['the old version itself', '1.0', '1.1', 1],
    ['a version above the banner', '1.2', '1.1', 1],
    ['a malformed version', '1.x', '1.1', 2],
  ])('should refuse %s as the minimum', (_label, min, current, count) => {
    const rendered: ReadSource = () =>
      TRACE_WORDING_RENDERERS.map(({ id }) => `'${id}'`).join('\n');
    expect(traceMinimumProblems(min, current, rendered)).toHaveLength(count);
  });

  it('should accept a new, rendered minimum and refuse one whose key is not rendered', () => {
    const rendered: ReadSource = () =>
      TRACE_WORDING_RENDERERS.map(({ id }) => `'${id}'`).join('\n');
    expect(traceMinimumProblems('1.1', '1.1', rendered)).toEqual([]);
    expect(traceMinimumProblems('1.1', '1.1', () => "'common.cookieConsent.message'")).toEqual(
      TRACE_WORDING_RENDERERS.map(({ source, id }) => `${source} does not render ${id}`)
    );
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
