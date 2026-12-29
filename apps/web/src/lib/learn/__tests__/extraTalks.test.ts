/**
 * The two extra talks (docs #465, plan L26): the arithmetic of their invented examples, recomputed from the shipped
 * texts in each language; the right quiz answers by what they say; titles mirrored from card to page; and the number of
 * talks the site states, wherever it states it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { LESSONS } from '../registry';
import { LIBRARY } from '../library';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';

const ROOT = path.resolve(__dirname, '../../../../../../packages/i18n/translations');
const read = (locale: string, ns: string) =>
  JSON.parse(readFileSync(path.join(ROOT, locale, `${ns}.json`), 'utf8'));
const A = 'where-saving-can-come-from';
const B = 'saving-at-your-pace';
/** An amount as written in each language: "R$ 1.000", "$1,000", "1.000 €". */
const AMOUNT: Record<string, RegExp> = {
  'pt-BR': /R\$\s?(\d[\d.]*)/g,
  en: /\$(\d[\d,]*)/g,
  es: /(\d[\d.]*)\s?€/g,
  de: /(\d[\d.]*)\s?€/g,
};
const amounts = (locale: string, text: string) =>
  [...text.matchAll(AMOUNT[locale])].map((m) => Number(m[1].replace(/[.,](?=\d{3}\b)/g, '')));
/** "75 − 35 = 40": a sum with the real minus sign (U+2212), as the explanations write it. */
const sum = (text: string) => {
  const m = text.match(/(\d+)\s*([−×+÷])\s*(\d+)\s*=\s*(\d+)/);
  if (!m) return undefined;
  const [, x, op, y, z] = m;
  const r = { '−': +x - +y, '×': +x * +y, '+': +x + +y, '÷': +x / +y }[op as '−' | '×' | '+' | '÷'];
  return r === +z;
};

describe.each(SUPPORTED_LOCALES.map((l) => [l]))('the extra talks in %s', (locale) => {
  const a = read(locale, `learn-${A}`);
  const b = read(locale, `learn-${B}`);

  it('should add up in the invented pizza and subscription example', () => {
    const [full, cooked, diff, four, five, sub1, sub2, subDiff] = amounts(
      locale,
      a.beat2.intro.join(' ')
    );
    expect(full - cooked).toBe(diff);
    expect([4 * diff, 5 * diff]).toEqual([four, five]);
    expect(sub1 - sub2).toBe(subDiff);
    // The quiz: its right answer (b) is the difference, and its explanation is a true sum.
    expect(amounts(locale, a.quiz.q1.options[LESSONS[A].blocks.quiz!.correctIndexes[0]])).toEqual([
      diff,
    ]);
    expect(sum(a.quiz.q1.explanation)).toBe(true);
  });

  it('should add up in the four ways of saving', () => {
    const text = b.beat2.intro.join(' ');
    const seen = amounts(locale, text);
    expect(seen).toEqual(expect.arrayContaining([600, 100, 75]));
    expect([6 * 100, 8 * 75, 10 + 15 + 20 + 25 + 30, 600 / 6]).toEqual([600, 600, 100, 100]);
    for (const step of ['10', '15', '20', '25', '30']) expect(text).toContain(step);
    expect(amounts(locale, b.quiz.q1.options[LESSONS[B].blocks.quiz!.correctIndexes[0]])).toEqual([
      600,
    ]);
    expect(sum(b.quiz.q1.explanation)).toBe(true);
  });

  it('should keep the right answers on what they say: not yet saved, and revisit the plan', () => {
    const [, aq2] = LESSONS[A].blocks.quiz!.correctIndexes;
    const [, bq2] = LESSONS[B].blocks.quiz!.correctIndexes;
    expect(a.quiz.q2.options[aq2]).toMatch(/^(Não|No|Nein)\b/);
    expect(b.quiz.q2.options[bq2]).toMatch(/Rever|Revisit|Revisar|neu überdenken/);
    // Borrowing is only ever the wrong answer.
    expect(b.quiz.q2.options[0]).toMatch(/dívida|Borrow|Endeudarte|Schulden/);
    expect(bq2).not.toBe(0);
  });

  it('should mirror each title from the card to the page', () => {
    const learn = read(locale, 'learn');
    for (const [id, cat] of [
      [A, a],
      [B, b],
    ] as const)
      expect(learn.arc[id].title).toBe(cat.lesson.h1);
  });

  it('should promise no Practice feature that is not live (the release-ordering wrap, plan L26)', () => {
    expect(b.beat3.wrap.join(' ')).not.toMatch(
      /meta vinculada|linked to a goal|vinculada a una meta|verknüpften Ziel/
    );
  });
});

describe('the number of talks the site states (plan L26)', () => {
  const talks = LIBRARY.filter((item) => item.kind === 'talk').length;
  const WORD: Record<string, string> = { en: 'Nine', 'pt-BR': 'Nove', es: 'Nueve', de: 'Neun' };

  it('should be nine: seven in the series and two extra', () => {
    expect(talks).toBe(9);
  });

  it('should say nine in every place that names the number', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const lib = read(locale, 'learn-library');
      expect(lib.pageIntro.conversations, locale).toMatch(new RegExp(`^${WORD[locale]}\\b`));
      expect(lib.seo.conversations.title, locale).toMatch(new RegExp(`^${WORD[locale]}\\b`));
    }
    expect(PAGE_SEO_CONFIG['learn/conversations'].title).toMatch(/^Nine\b/);
    const llms = readFileSync(path.resolve(__dirname, '../../../../public/llms.txt'), 'utf8');
    expect(llms).not.toMatch(/\b[Ss]even (short )?conversations\b/);
    expect(llms.match(/\b[Nn]ine (short )?conversations\b/g)).toHaveLength(2);
  });
});
