/**
 * Register 5.766 · breadcrumb structured data names its crumbs from the catalogues in every
 * locale — /help, /security, /legal/* and /learn used English literals ("Home", "Help",
 * "Terms of Use") on every locale until 2026-11-06 (the service pages were fixed in 5.643).
 * Reads the SERVED JSON-LD: every crumb name equals its catalogue value.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const TRANSLATIONS = path.resolve(__dirname, '../../packages/i18n/translations');
const LOCALES = ['en', 'de', 'es', 'pt-BR'] as const;
const read = (locale: string, ns: string) =>
  JSON.parse(fs.readFileSync(path.join(TRANSLATIONS, locale, `${ns}.json`), 'utf8'));

/** route → the crumb names it must serve, from the catalogues. */
function expected(locale: string): Record<string, string[]> {
  const home = read(locale, 'landing-b2c').seo.jsonLd.breadcrumbHome as string;
  const learn = read(locale, 'learn').nav as { home: string; label: string };
  return {
    '/help': [home, read(locale, 'landing-help').seo.title],
    '/security': [home, read(locale, 'security').seo.title],
    '/legal/terms': [home, read(locale, 'legal/terms').seo.title],
    '/legal/privacy': [home, read(locale, 'legal/privacy').seo.title],
    '/legal/cookies': [home, read(locale, 'legal/cookies').seo.title],
    '/learn': [learn.home, learn.label],
    '/learn/conversations': [
      learn.home,
      learn.label,
      read(locale, 'learn-library').title.conversations,
    ],
    '/learn/stories': [learn.home, learn.label, read(locale, 'learn-library').title.stories],
    '/tools/resources/adelaide-money-workbook': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').workbook.name as string,
    ],
    '/tools/resources/where-could-this-money-come-from': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').savingSpace.title as string,
    ],
    '/tools/resources/one-amount-different-paths': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').oneAmount.title as string,
    ],
    '/tools/resources/a-little-at-a-time': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').challenges['a-little-at-a-time'].title as string,
    ],
    '/tools/resources/at-my-own-pace': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').challenges['at-my-own-pace'].title as string,
    ],
    '/tools/resources/a-plan-to-get-there': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').challenges['a-plan-to-get-there'].title as string,
    ],
    '/tools/resources/four-weeks-to-get-started': [
      learn.home,
      read(locale, 'tools-shared').landing.hero.kicker as string,
      read(locale, 'tools-resources').challenges['four-weeks-to-get-started'].title as string,
    ],
    '/learn/bitcoin-history': [
      learn.home,
      learn.label,
      read(locale, 'btc-history-ui').page.title as string,
    ],
    '/learn/gold-history': [
      learn.home,
      learn.label,
      read(locale, 'gold-history').page.title as string,
    ],
    '/learn/payment-history': [
      learn.home,
      learn.label,
      read(locale, 'payment-history').page.title as string,
    ],
    '/learn/financial-crises': [
      learn.home,
      learn.label,
      read(locale, 'financial-crises').page.title as string,
    ],
    '/learn/monetary-reforms': [
      learn.home,
      learn.label,
      read(locale, 'stories')['monetary-reforms'].title as string,
    ],
    '/learn/franklin-compound-interest': [
      learn.home,
      learn.label,
      read(locale, 'stories')['franklin-compound-interest'].title as string,
    ],
    '/learn/growth-is-not-a-straight-line': [
      learn.home,
      learn.label,
      read(locale, 'stories')['growth-is-not-a-straight-line'].title as string,
    ],
    '/learn/germany-hyperinflation-1923': [
      learn.home,
      learn.label,
      read(locale, 'stories')['germany-hyperinflation-1923'].title as string,
    ],
    '/learn/dollar-role-scenarios': [
      learn.home,
      learn.label,
      read(locale, 'stories')['dollar-role-scenarios'].title as string,
    ],
    '/learn/stablecoins': [
      learn.home,
      learn.label,
      read(locale, 'stories').stablecoins.title as string,
    ],
    '/learn/phone-banking': [
      learn.home,
      learn.label,
      read(locale, 'stories')['phone-banking'].title as string,
    ],
    '/learn/hyperinflation-history': [
      learn.home,
      learn.label,
      read(locale, 'stories')['hyperinflation-history'].title as string,
    ],
  };
}

for (const locale of LOCALES) {
  for (const [route, names] of Object.entries(expected(locale))) {
    test(`should serve catalogue crumb names when /${locale}${route} is crawled`, async ({
      page,
    }) => {
      await page.goto(`/${locale}${route}`);
      const objects = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => {
          const parsed = JSON.parse(s.textContent ?? 'null');
          return Array.isArray(parsed) ? parsed : [parsed];
        })
      );
      const crumbs = objects.find((o) => o?.['@type'] === 'BreadcrumbList');
      expect(crumbs, 'a BreadcrumbList is served').toBeTruthy();
      expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(names);
      const last = crumbs.itemListElement.at(-1).item;
      if (last) expect(String(last)).toMatch(new RegExp(`/${locale}${route}$`));
    });
  }
}
