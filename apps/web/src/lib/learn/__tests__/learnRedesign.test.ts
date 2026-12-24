/**
 * The Learn redesign (docs #393): what its texts and registry must keep.
 *
 * - The seven talks sit under three topics, in series order, none split.
 * - Every talk lists sources; every source is used and has a label in every language.
 * - The one shared line says both things REAL_TALK.md section 10 asks of every talk (who runs
 *   diBoaS, and that this is not advice), and Talk 6 says diBoaS does not lend money, unqualified.
 * - Tool pages that name Talk 1 use its current title.
 * - The English search fallbacks in code are the catalogue's own texts.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LOCALES } from '@diboas/i18n/config';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { LESSONS, LESSON_SOURCES, getSeriesLessons } from '@/lib/learn';

const ROOT = join(__dirname, '../../../../../../packages/i18n/translations');
type Json = Record<string, unknown>;
const read = (locale: string, ns: string): Json =>
  JSON.parse(readFileSync(join(ROOT, locale, `${ns}.json`), 'utf8')) as Json;
const at = (obj: Json, path: string): string =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj) as string;

describe('topics and sources', () => {
  it('should keep the talks of each topic together, in series order', () => {
    expect(getSeriesLessons().map((talk) => talk.group)).toEqual([
      ...Array(2).fill('growth'),
      ...Array(3).fill('space'),
      ...Array(2).fill('debt'),
    ]);
  });

  it('should list known sources for every talk, use every source, and link over https', () => {
    const used = new Set(Object.values(LESSONS).flatMap((talk) => talk.sources));
    for (const talk of Object.values(LESSONS)) expect(talk.sources.length).toBeGreaterThan(0);
    expect([...used].sort()).toEqual(Object.keys(LESSON_SOURCES).sort());
    for (const url of Object.values(LESSON_SOURCES)) expect(url).toMatch(/^https:\/\//);
  });
});

describe.each(SUPPORTED_LOCALES)('texts (%s)', (locale) => {
  const learn = read(locale, 'learn');

  it('should label every source', () => {
    for (const id of Object.keys(LESSON_SOURCES))
      expect(at(learn, `redesign.sourceLabels.${id}`)?.length).toBeGreaterThan(0);
  });

  it('should name the conflict of interest and that it is not advice in the shared line', () => {
    const line = at(learn, 'redesign.reading.disclosure');
    const says: Record<string, [RegExp, RegExp]> = {
      en: [/I run diBoaS/, /not going to tell you what to do/],
      'pt-BR': [/Eu toco a diBoaS/, /não vou te dizer o que fazer/],
      es: [/Yo llevo diBoaS/, /No te voy a decir qué hacer/],
      de: [/Ich stehe hinter diBoaS/, /sage dir nicht, was du tun sollst/],
    };
    for (const pattern of says[locale]) expect(line).toMatch(pattern);
  });

  it('should say in Talk 6 that diBoaS does not lend money, with no qualifier', () => {
    const text = JSON.stringify(at(read(locale, 'learn-clearing-debt'), 'beat3.intro'));
    const says: Record<string, string> = {
      en: 'diBoaS does not lend money.',
      'pt-BR': 'A diBoaS não empresta dinheiro.',
      es: 'diBoaS no presta dinero.',
      de: 'diBoaS vergibt keine Kredite.',
    };
    expect(text).toContain(says[locale]);
  });

  it('should name Talk 1 by its current title wherever a tool page links to it', () => {
    const title = at(read(locale, 'learn-compound-interest'), 'lesson.h1');
    const links = readdirSync(join(ROOT, locale))
      .filter((file) => file.startsWith('tools-'))
      .map((file) => read(locale, file.replace('.json', '')).lessonLink as Json | undefined)
      .filter((link): link is Json => Boolean(link))
      .filter((link) => (link.href ?? '/learn/compound-interest') !== '/business');
    expect(links).toHaveLength(9);
    for (const link of links) expect(link.linkText).toContain(title);
  });
});

describe('search fallbacks', () => {
  it('should equal the English catalogue for Learn and every talk', () => {
    const pages: [string, string][] = [
      ['learn', 'learn'],
      ...Object.values(LESSONS).map((t): [string, string] => [`learn/${t.slug}`, t.namespace]),
    ];
    const config = PAGE_SEO_CONFIG as Record<string, { title: string; description: string }>;
    for (const [key, ns] of pages) {
      expect(config[key].title, key).toBe(at(read('en', ns), 'seo.title'));
      expect(config[key].description, key).toBe(at(read('en', ns), 'seo.description'));
    }
  });
});
