/**
 * Gate STORY-INVARIANTS-1: every Learn story says what was approved, in four languages, with the sources and links it was
 * approved with (docs #387).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { goldEventIds } from '@/lib/gold-history/data';
import { citedPlaces, needText, sourceNumber, storyParagraphs } from '../citations';
import { STORIES, type StoryId } from '../registry';
import { parseStoryText } from '../richText';
import { APPROVED, APPROVED_UI } from './approved';

const TRANSLATIONS = path.resolve(__dirname, '../../../../../../packages/i18n/translations');
interface Texts {
  [key: string]: string | Texts | Texts[] | string[];
}
const catalogue = (locale: string): Record<string, Texts> =>
  JSON.parse(readFileSync(path.join(TRANSLATIONS, locale, 'stories.json'), 'utf8'));
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings);
const flat = (locale: string) =>
  flattenMessages(catalogue(locale) as never, 'stories') as Record<string, string>;
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
/** "2,750", "2.750" and "1.40"/"1,40" are one number each; the order in a sentence differs between languages. */
const numbers = (text: string) =>
  (text.replace(/<\/?[a-z0-9]+>|\[[a-z0-9,-]+\]/g, '').match(/\d+(?:[.,]\d+)*/g) ?? [])
    .map((n) => n.replace(/[.,]/g, ''))
    .sort();
/** Advice and promises in the four languages. Denials ("not a prediction") pass. */
const ADVICE = new RegExp(
  [
    'you should (buy|sell|invest|move|convert|save)|guaranteed (return|profit)|risk-free|safe (investment|haven)|will (collapse|crash|rise)',
    'você deve(ria)? (comprar|vender|investir|trocar)|retornos? garantidos?|sem risco|porto seguro|vai (quebrar|desabar)',
    'deberías (comprar|vender|invertir|cambiar)|rentabilidad garantizada|sin riesgo|valor refugio|va a (quebrar|hundirse)',
    'du solltest (kaufen|verkaufen|investieren|tauschen)|garantierte[nrs]? (Rendite|Gewinn)|risikofrei|sicherer Hafen|wird (zusammenbrechen|abstürzen)',
  ].join('|'),
  'i'
);
const ids = Object.keys(STORIES) as StoryId[];

describe.each(ids)('story %s', (id) => {
  const story = STORIES[id];
  const approved = APPROVED[id];

  it('should keep the approved sources, in the approved order', () => {
    expect(story.sources.map((s) => [s.id, s.url, s.language])).toEqual(approved.sources);
    for (const s of story.sources) expect(new URL(s.url).protocol).toBe('https:');
    expect(new Set(story.sources.map((s) => s.url)).size).toBe(story.sources.length);
  });

  it.each(SUPPORTED_LOCALES)('should keep every part of the approved text in %s', (locale) => {
    const { sections, ...rest } = catalogue(locale)[id];
    const parts = {
      ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, hash(v)])),
      ...Object.fromEntries(Object.entries(sections).map(([k, v]) => [`sections.${k}`, hash(v)])),
    };
    expect(parts).toEqual(approved.texts[locale]);
  });

  it.each(SUPPORTED_LOCALES)('should hold exactly the texts the page reads in %s', (locale) => {
    const c = catalogue(locale)[id];
    const of = (kind: string) =>
      story.blocks.flatMap((b) => (b.kind === kind && 'id' in b ? [b.id as string] : []));
    expect(Object.keys(c.sections)).toEqual(of('section'));
    expect(Object.keys(c.figures)).toEqual(of('figure'));
    expect(Object.keys(c.sources)).toEqual(story.sources.map((s) => s.id));
    expect(Object.keys(flat(locale)).sort()).toEqual(Object.keys(flat('en')).sort());
    for (const s of strings(c)) expect(s.trim().length).toBeGreaterThan(0);
  });

  it.each(SUPPORTED_LOCALES)('should cite and link in the approved places in %s', (locale) => {
    const messages = flat(locale);
    const cited: Record<string, string[]> = {};
    const links: Record<string, string[]> = {};
    for (const { place, text } of storyParagraphs(story, messages))
      for (const part of parseStoryText(text)) {
        if (part.kind === 'sources') (cited[place] ??= []).push(...part.ids);
        if (part.kind === 'link') (links[place] ??= []).push(part.name);
      }
    expect(cited).toEqual(approved.citations);
    expect(links).toEqual(approved.links);
    // Numbers in the text count up, and no paragraph cites the same source twice (its id must be unique).
    expect([...new Set(Object.values(cited).flat())]).toEqual(story.sources.map((s) => s.id));
    for (const list of Object.values(cited)) expect(new Set(list).size).toBe(list.length);
    expect(Object.keys(citedPlaces(story, messages)).sort()).toEqual(
      story.sources.map((s) => s.id).sort()
    );
  });

  it.each(SUPPORTED_LOCALES)('should leave no mark unread and name only known links in %s', (l) => {
    const names = new Set<string>();
    for (const s of strings(catalogue(l)[id]))
      for (const part of parseStoryText(s)) {
        if (part.kind === 'text') expect(part.text).not.toMatch(/[*<>[\]]/);
        if (part.kind === 'link') names.add(part.name);
      }
    expect([...names].sort()).toEqual(Object.keys(story.links).sort());
  });

  it.each(SUPPORTED_LOCALES)('should follow the house rules of writing in %s', (locale) => {
    for (const s of strings(catalogue(locale)[id])) {
      expect(s, 'percent').not.toMatch(/\d[\s\u00a0\u202f]+%/);
      expect(s, 'dash').not.toMatch(/—|\s–\s/);
      expect(s, 'internal id').not.toMatch(/(GOLD|MON|SAV|MKT)-\d|#\d{3}/);
      expect(s, 'advice').not.toMatch(ADVICE);
    }
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))(
    'should be translated, with the same numbers as English in %s',
    (locale) => {
      const c = flat(locale);
      for (const [key, text] of Object.entries(flat('en'))) {
        if (!key.startsWith(`${story.messages}.`)) continue;
        expect(numbers(c[key]), key).toEqual(numbers(text));
        if (/\.(body|title|subtitle|description|category|caption|what)/.test(key))
          expect(c[key], key).not.toBe(text);
      }
    }
  );
});

describe('words shared by the stories', () => {
  it.each(SUPPORTED_LOCALES)('should be the approved ones in %s', (locale) => {
    expect(hash(catalogue(locale).ui)).toBe(APPROVED_UI[locale]);
    for (const s of strings(catalogue(locale).ui)) {
      expect(s).not.toMatch(ADVICE);
      expect(s).not.toMatch(/—|\s–\s/);
    }
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))('should be translated in %s', (locale) => {
    const [own, en] = [strings(catalogue(locale).ui), strings(catalogue('en').ui)];
    expect(own.filter((s, i) => s === en[i])).toEqual([]);
  });

  it('should stop the page on an unknown source or a missing text', () => {
    expect(() => sourceNumber(STORIES['monetary-reforms'], 'nowhere')).toThrow(/nowhere/);
    expect(() => needText({}, 'stories.x.title')).toThrow(/stories\.x\.title/);
  });
});

describe('links out of the stories', () => {
  it('should open pages and gold stories that exist', () => {
    const app = path.resolve(__dirname, '../../../app/[locale]/(landing)');
    for (const id of ids)
      for (const href of Object.values(STORIES[id].links) as string[]) {
        if (href === PRACTICE_APP_URL) continue;
        const [page, hash] = href.split('#');
        expect(() => readFileSync(path.join(app, page, 'page.tsx')), href).not.toThrow();
        if (hash) expect(goldEventIds, href).toContain(hash.replace(/^story-/, ''));
      }
  });

  it('should say in Practice links and the closing note that nothing here is a prediction', () => {
    const denial = { en: 'Neither is', 'pt-BR': 'Nenhuma das', es: 'Ninguna de', de: 'Keines der' };
    for (const l of SUPPORTED_LOCALES)
      expect(flat(l)['stories.monetary-reforms.nextStep.body']).toContain(denial[l]);
  });
});
