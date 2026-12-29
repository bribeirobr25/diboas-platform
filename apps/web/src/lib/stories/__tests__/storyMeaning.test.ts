/**
 * Gate STORY-INVARIANTS-1: what a story must keep saying, and must never say, in four languages, even when a changed text
 * is approved anew (audit of 2026-12-25: a sentence turned into its opposite was seen by its fingerprint only).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenMessages, SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { STORIES, type StoryId } from '../registry';
import { hyperinflation } from './meaning/hyperinflation';
import { phoneBanking } from './meaning/phoneBanking';
import { stablecoins } from './meaning/stablecoins';
import { SAFE, type Meaning } from './meaning/types';

const TRANSLATIONS = path.resolve(__dirname, '../../../../../../packages/i18n/translations');
/** Older than this rule; each keeps its facts in `storyContent.test.ts`. */
const EARLIER = [
  'monetary-reforms',
  'franklin-compound-interest',
  'growth-is-not-a-straight-line',
  'germany-hyperinflation-1923',
  'dollar-role-scenarios',
];
const MEANING: Partial<Record<StoryId, Meaning>> = {
  stablecoins,
  'phone-banking': phoneBanking,
  'hyperinflation-history': hyperinflation,
};

const read = (locale: string, id: string) =>
  JSON.parse(readFileSync(path.join(TRANSLATIONS, locale, 'stories.json'), 'utf8'))[id];

it('should guard the meaning of every story since the stablecoins', () => {
  expect(Object.keys(MEANING).sort()).toEqual(
    Object.keys(STORIES)
      .filter((id) => !EARLIER.includes(id))
      .sort()
  );
});

it('should tell praise from an insurance', () => {
  const left = (text: string) => text.replace(SAFE.allowed, '');
  for (const praise of [
    'a safe app',
    'um app seguro',
    'É tão seguro quanto dinheiro no banco',
    'una app segura',
    'eine sichere App',
  ])
    expect(left(praise)).toMatch(SAFE.words);
  for (const insurance of [
    'um seguro de depósitos',
    'O seguro só ajuda',
    'ese seguro solo ayuda',
    'Uma pessoa segura um celular',
  ])
    expect(left(insurance)).not.toMatch(SAFE.words);
  // A hand holding a phone is not praise, but the same word after the thing still is.
  expect(left('um celular, uma maquininha segura')).toMatch(SAFE.words);
  // "Segura uma vez configurada" is praise, not a hand (audit of plan L25).
  expect(left('É segura uma vez configurada')).toMatch(SAFE.words);
});

describe.each(Object.entries(MEANING))('the meaning of %s', (id, { titles, must, never }) => {
  describe.each(SUPPORTED_LOCALES.map((l) => [l]))('in %s', (locale) => {
    const story = read(locale, id);
    const texts = flattenMessages(story) as Record<string, string>;

    it('should call its sections by their own titles, in order', () => {
      const own = Object.values(story.sections as Record<string, { title: string }>);
      expect(own.map((section) => section.title)).toEqual(titles[locale]);
    });

    it('should keep the sentences that carry its limits', () => {
      const nth = ['en', 'pt-BR', 'es', 'de'].indexOf(locale);
      for (const [key, phrases] of Object.entries(must))
        expect(texts[key], key).toContain(phrases[nth]);
    });

    it('should neither praise, advise nor promise', () => {
      expect(Object.keys(texts).length).toBeGreaterThan(40);
      for (const { words, allowed, notIn = [] } of never)
        for (const [key, text] of Object.entries(texts)) {
          if (notIn.includes(key)) continue;
          expect(allowed ? text.replace(allowed, '') : text, key).not.toMatch(words);
        }
    });
  });
});
