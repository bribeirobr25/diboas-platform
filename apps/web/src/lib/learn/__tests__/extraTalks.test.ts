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

/** Every number written in a paragraph, in order ("R$ 1.000" and "$1,000" read as 1000). */
const numbers = (text: string) =>
  [...text.matchAll(/\d[\d.,]*\d|\d/g)].map((m) => Number(m[0].replace(/[.,](?=\d{3}\b)/g, '')));
/** The count words of the examples, as each language writes them. */
const WORDS: Record<string, { a: [string, string]; b: [string, string, string] }> = {
  'pt-BR': { a: ['quatro', 'cinco'], b: ['Seis', 'oito', 'cinco'] },
  en: { a: ['Four', 'five'], b: ['Six', 'eight', 'five'] },
  es: { a: ['cuatro', 'cinco'], b: ['Seis', 'ocho', 'cinco'] },
  de: { a: ['vier', 'fünf'], b: ['Sechs', 'acht', 'fünf'] },
};
const SIX_MONTHS: Record<string, string> = {
  'pt-BR': 'seis meses',
  en: 'six months',
  es: 'seis meses',
  de: 'sechs Monaten',
};

/**
 * A promise, a return or praise about money, told from the shipped denials by its context: "isn't a promise",
 * "doesn't guarantee", "no interest or expected return is needed" are honest; "earns a return" and "guaranteed" are
 * not (plan L26 section 10).
 */
const DENIALS =
  /(?:doesn't|does not|isn't|is not|don't need|não é|não garante|nem garante|não é preciso|no es|no garantiza|ni garantiza|no hace falta|ist kein|keine|garantiert nicht|nicht garantiert|brauchst du keine)[^.;]{0,60}/gi;
const CLAIM =
  /\b(earns?|guarantee\w*|promis\w*|best|safe|rendimento|rende\b|garant\w*|promess\w*|melhor|seguro|rentabilidad|rendimiento|promet\w*|mejor|segur[oa]|Rendite|Zinsen bringt|garantiert|Versprechen|verspricht|beste[nrsm]?|sicher(e[nrsm]?)?)\b/i;
const claims = (text: string) => text.replace(DENIALS, ' ').match(CLAIM)?.[0];

it('should tell a claim from a denial', () => {
  for (const honest of [
    "Your way of saving can change; it isn't a promise.",
    "You don't need an interest rate or expected return to understand the simple division above.",
    "Comparing costs doesn't set money aside or guarantee that it will be available.",
    'O jeito de guardar pode mudar; não é uma promessa.',
    'Ein Kostenvergleich legt kein Geld zurück und garantiert nicht, dass etwas übrig bleibt.',
    'Vielleicht bestellt die Person lieber.',
  ])
    expect(claims(honest), honest).toBeUndefined();
  for (const claim of [
    'This habit earns a return.',
    'A guaranteed $100 a month.',
    'O melhor jeito de guardar.',
    'Das ist die beste Art zu sparen.',
    'Das ist eine sichere Sache.',
  ])
    expect(claims(claim), claim).toBeDefined();
});

describe.each(SUPPORTED_LOCALES.map((l) => [l]))('the extra talks in %s', (locale) => {
  const a = read(locale, `learn-${A}`);
  const b = read(locale, `learn-${B}`);

  it('should add up in the invented pizza and subscription example, every number read from the text', () => {
    const [pizza, subscription] = a.beat2.intro;
    const [full, cooked, diff, four, five, ...rest] = numbers(pizza);
    expect(rest, 'no other number in the pizza paragraph').toEqual([]);
    expect([full - cooked, 4 * diff, 5 * diff]).toEqual([diff, four, five]);
    for (const word of WORDS[locale].a) expect(pizza).toContain(word);
    const [sub1, sub2, subDiff, ...more] = numbers(subscription);
    expect(more).toEqual([]);
    expect(sub1 - sub2).toBe(subDiff);
    // The quiz: its right answer is the difference, and its explanation uses the talk's own figures.
    expect(amounts(locale, a.quiz.q1.options[LESSONS[A].blocks.quiz!.correctIndexes[0]])).toEqual([
      diff,
    ]);
    expect(numbers(a.quiz.q1.explanation)).toEqual([full, cooked, diff]);
    expect(sum(a.quiz.q1.explanation)).toBe(true);
  });

  it('should add up in the four ways of saving, every number read from the text', () => {
    const [equal, pace, date, noGoal] = b.beat2.intro;
    const [goal, step, stepAlt, ...rest] = numbers(equal);
    expect(rest).toEqual([]);
    const [six, eight, fiveSteps] = WORDS[locale].b;
    expect(equal).toContain(six);
    expect(equal).toContain(eight);
    expect([6 * step, 8 * stepAlt]).toEqual([goal, goal]);
    const [target, ...steps] = numbers(pace);
    const together = steps.pop();
    expect(pace).toContain(fiveSteps);
    expect(steps).toHaveLength(5);
    expect(steps.reduce((x, y) => x + y, 0)).toBe(target);
    expect(together).toBe(target);
    const [byDate, monthly, ...dateRest] = numbers(date);
    expect(dateRest).toEqual([]);
    expect(date).toContain(SIX_MONTHS[locale]);
    expect(byDate / 6).toBe(monthly);
    expect(numbers(noGoal)).toEqual([]);
    expect(amounts(locale, b.quiz.q1.options[LESSONS[B].blocks.quiz!.correctIndexes[0]])).toEqual([
      goal,
    ]);
    expect(numbers(b.quiz.q1.explanation)).toEqual([6, step, goal]);
    expect(sum(b.quiz.q1.explanation)).toBe(true);
  });

  it('should make no promise, return claim or praise about money in either talk', () => {
    const strings = (o: unknown): string[] =>
      typeof o === 'string' ? [o] : Object.values(o as object).flatMap(strings);
    for (const text of [...strings(a), ...strings(b)]) expect(claims(text), text).toBeUndefined();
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
    const wrap = b.beat3.wrap.join(' ');
    expect(wrap).not.toMatch(
      /meta vinculada|linked to a goal|vinculada a una meta|verknüpften Ziel/
    );
    // No challenge, goal contribution or confirmation step: those are Practice features not yet live.
    expect(wrap).not.toMatch(
      /desafio|challenge|reto|Challenge|contribu|aportaci|Einzahlung|confirma|bestätig/i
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
    expect(llms).not.toMatch(/\b[Ss]even (short )?(conversations|talks)\b/);
    // "a series of seven" names the numbered talks: the number of core talks, in each language.
    const SEVEN: Record<string, string> = {
      en: 'seven',
      'pt-BR': 'sete',
      es: 'siete',
      de: 'sieben',
    };
    const core = Object.values(LESSONS).filter((l) => l.kind === 'core').length;
    expect(core).toBe(7);
    for (const locale of SUPPORTED_LOCALES)
      expect(read(locale, 'learn-library').pageIntro.conversations).toContain(SEVEN[locale]);
    expect(llms.match(/\b[Nn]ine (short )?conversations\b/g)).toHaveLength(2);
  });
});
