/**
 * SITE-FOOTER-1 (P19 B3, 5.1127; DR-2026-12-16) · the website footer the founder asked for.
 *
 * - Links, in his order: For You, Market, Money Tools, BTC History, Real Talk, About, Protocols,
 *   Help. For Business and Strategies are gone from the footer (their pages stay live).
 * - Every link the header also carries (Market, BTC History, Real Talk, Money Tools, About,
 *   Protocols) has the header's own label in every locale, so one destination keeps one name.
 * - The sentence is each language's hero sentence: en, es and de read the EU hero's headline,
 *   pt-BR its own hero's. Changing a hero without the footer, or the reverse, fails here.
 * - Two legal paragraphs, the educational-purposes one and the AI one: the config passes exactly
 *   `general` and `ai`, no catalogue keeps another footer notice, and no copy sends readers to a
 *   notice in the footer (the FAQ answer on the EU crypto rules did, until B3). The `/market` page's own note stays.
 *
 * The rendered footer is checked in four locales by `tests/e2e/siteFooter.spec.ts`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';
import { makeEuLandingConfig } from '../landing-b2c-eu';
import { B2C_PTBR_HERO_CONFIG } from '../landing-b2c-ptbr';
import {
  B2C_FOOTER_DISCLOSURES,
  B2C_FOOTER_NAV,
  MARKET_FOOTER_EXTRA_DISCLOSURES,
} from '../landing-b2c';
import { ROUTES } from '../routes';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TRANSLATIONS = join(__dirname, '../../../../../packages/i18n/translations');
type Json = Record<string, unknown>;
const read = (locale: string, ns: string): Json =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${ns}.json`), 'utf8')) as Json;
const at = (obj: Json, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);

/** Every catalogue of a locale, by its namespace path (`legal/cookies`), parsed. */
const catalogues = (locale: string): [string, Json][] => {
  const base = join(TRANSLATIONS, locale);
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.json')) files.push(path);
    }
  };
  walk(base);
  return files.map((file) => [
    relative(base, file).replace(/\.json$/, ''),
    JSON.parse(readFileSync(file, 'utf8')) as Json,
  ]);
};

/** Every `footer` object in a catalogue, by its dotted path. */
const footers = (value: unknown, path = ''): [string, Json][] => {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as Json).flatMap(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    const own: [string, Json][] =
      key === 'footer' && child && typeof child === 'object' ? [[here, child as Json]] : [];
    return [...own, ...footers(child, here)];
  });
};

/** Every string in a catalogue. */
const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value as Json).flatMap(strings)
      : [];

/** A sentence that names the footer and a notice in it, in any of the four languages. */
const FOOTER_WORD = /\b(footer|foot of)\b|fußzeile|pie de página|rodapé/i;
const NOTICE_WORD = /\b(notice|disclaimer|warning)|hinweis|warnung|\baviso|advertencia|alerta/i;

describe('SITE-FOOTER-1: the footer links', () => {
  it("should list the founder's links in his order, each to its page", () => {
    expect(B2C_FOOTER_NAV.map((link) => [link.id, link.href])).toEqual([
      ['forYou', ROUTES.HOME],
      ['market', ROUTES.MARKET],
      ['moneyTools', ROUTES.TOOLS],
      ['btcHistory', ROUTES.LEARN_BITCOIN_HISTORY],
      ['learn', ROUTES.LEARN],
      ['about', ROUTES.ABOUT],
      ['protocols', ROUTES.PROTOCOLS],
      ['help', '/help'],
    ]);
  });

  it('should read every label from landing-b2c.footer.nav', () => {
    for (const link of B2C_FOOTER_NAV)
      expect(link.labelKey).toBe(`landing-b2c.footer.nav.${link.id}`);
  });

  it.each(LOCALES)(
    "should give every link the header also carries the header's label in %s",
    (locale) => {
      const footer = read(locale, 'landing-b2c');
      const common = read(locale, 'common');
      for (const id of ['market', 'btcHistory', 'learn', 'moneyTools', 'about', 'protocols']) {
        const label = at(footer, `footer.nav.${id}`);
        expect(typeof label === 'string' && label.length > 0, id).toBe(true);
        expect(label, id).toBe(at(common, `navigation.landing.${id}`));
      }
    }
  );

  it.each(LOCALES)('should hold exactly the eight link labels in %s', (locale) => {
    const nav = at(read(locale, 'landing-b2c'), 'footer.nav') as Json;
    expect(Object.keys(nav).sort()).toEqual(B2C_FOOTER_NAV.map((link) => link.id).sort());
  });
});

describe('SITE-FOOTER-1: the footer sentence', () => {
  it.each(LOCALES)('should equal the hero sentence in %s', (locale) => {
    const catalogue = read(locale, 'landing-b2c');
    // The key each home page's hero really renders, read from its config.
    const heroKey =
      locale === 'pt-BR'
        ? B2C_PTBR_HERO_CONFIG.content.title
        : makeEuLandingConfig(locale).hero.content.title;
    expect(heroKey.startsWith('landing-b2c.')).toBe(true);
    const headline = at(catalogue, heroKey.slice('landing-b2c.'.length));
    expect(typeof headline === 'string' && headline.length > 0).toBe(true);
    expect(at(catalogue, 'footer.tagline')).toBe(headline);
  });
});

describe('SITE-FOOTER-1: the two legal paragraphs', () => {
  it('should pass exactly the educational-purposes and AI paragraphs', () => {
    expect(B2C_FOOTER_DISCLOSURES).toEqual({
      general: 'landing-b2c.footer.disclosures.general',
      ai: 'landing-b2c.footer.disclosures.ai',
    });
  });

  it.each(LOCALES)('should keep only those two and the /market note in %s', (locale) => {
    const disclosures = at(read(locale, 'landing-b2c'), 'footer.disclosures') as Json;
    expect(Object.keys(disclosures).sort()).toEqual(['ai', 'general', 'marketAnalysis']);
    for (const key of Object.keys(disclosures)) {
      const text = disclosures[key];
      expect(typeof text === 'string' && text.length > 0, key).toBe(true);
    }
    expect(MARKET_FOOTER_EXTRA_DISCLOSURES).toEqual([
      'landing-b2c.footer.disclosures.marketAnalysis',
    ]);
  });
});

describe('SITE-FOOTER-1: no other footer notice anywhere', () => {
  it.each(LOCALES)('should keep footer notices only in landing-b2c in %s', (locale) => {
    const found = catalogues(locale).flatMap(([ns, catalogue]) =>
      footers(catalogue)
        .filter(
          ([, footer]) =>
            'disclosures' in footer || /disclaimer|notice/i.test(Object.keys(footer).join(' '))
        )
        .map(([path]) => `${ns}:${path}`)
    );
    expect(found).toEqual(['landing-b2c:footer']);
  });

  it.each(LOCALES)('should send no reader to a notice in the footer in %s', (locale) => {
    const pointers = catalogues(locale).flatMap(([ns, catalogue]) =>
      strings(catalogue)
        .flatMap((text) => text.split(/(?<=[.!?])\s+/))
        .filter((sentence) => FOOTER_WORD.test(sentence) && NOTICE_WORD.test(sentence))
        .map((sentence) => `${ns}: ${sentence}`)
    );
    expect(pointers).toEqual([]);
  });
});

/**
 * 5.1131: the two /market views rendered the footer without its sentence (they passed no
 * `taglineKey`) while every other page carried it. Every page that renders `MinimalFooter` must
 * pass a sentence (the hero's; the business page passes its own B2B one), so no page drops it again.
 */
describe('SITE-FOOTER-1: the sentence on every page', () => {
  const APP = join(__dirname, '../../app');
  const pages = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : pages(path);
      return entry.name.endsWith('.tsx') ? [path] : [];
    });

  it('should pass a footer sentence wherever the footer renders', () => {
    const missing = pages(APP).flatMap((file) => {
      const code = stripComments(readFileSync(file, 'utf8'));
      const footers = code.match(/<MinimalFooter\b[^>]*>/g) ?? [];
      return footers
        .filter((tag) => !/\staglineKey="landing-b2[bc]\.footer\.tagline"/.test(tag))
        .map(() => relative(APP, file));
    });
    expect(missing).toEqual([]);
    expect(
      pages(APP).filter((f) => readFileSync(f, 'utf8').includes('<MinimalFooter')).length
    ).toBeGreaterThan(20);
  });
});
