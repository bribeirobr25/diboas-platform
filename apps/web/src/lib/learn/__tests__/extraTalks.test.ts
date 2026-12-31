/**
 * The extra talks, A and B (docs #465, plan L26) and C and D (docs #482, plan L30 v3): the arithmetic of their invented examples, recomputed from the shipped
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
import { resourcePath } from '@/lib/tools-resources/registry';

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
  const WORD: Record<string, string> = { en: 'Eleven', 'pt-BR': 'Onze', es: 'Once', de: 'Elf' };

  it('should be eleven: seven in the series and four extra (docs #465, #482)', () => {
    expect(talks).toBe(11);
  });

  it('should say eleven in every place that names the number', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const lib = read(locale, 'learn-library');
      expect(lib.pageIntro.conversations, locale).toMatch(new RegExp(`^${WORD[locale]}\\b`));
      expect(lib.seo.conversations.title, locale).toMatch(new RegExp(`^${WORD[locale]}\\b`));
    }
    expect(PAGE_SEO_CONFIG['learn/conversations'].title).toMatch(/^Eleven\b/);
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
    expect(llms.match(/\b[Ee]leven (short )?conversations\b/g)).toHaveLength(2);
    expect(llms).not.toMatch(/\b[Nn]ine (short )?conversations\b/);
  });
});

/**
 * Talks C and D (docs #482, plan L30 v3, BAR's approval 8224555977): every number of the invented examples recomputed
 * from the shipped text, the right answers by what they say, no promise or claim, the no-lending line of Talk 6 word
 * for word, and nothing that points at a tool, resource or Practice journey that is not live.
 */
const C = 'received-money';
const D = 'money-paths';
const all = (o: unknown): string[] =>
  typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(all) : [];
/** Amounts in C and D, read robustly: a trailing comma or full stop ends the number ("$8,000," "R$ 8.000."). */
const cdAmounts = (locale: string, text: string) =>
  [...text.matchAll(AMOUNT[locale])].map((m) =>
    Number(m[1].replace(/[.,]$/, '').replace(/[.,](?=\d{3}\b)/g, ''))
  );
/** "12 × 550 = 6.600; 6.600 − 6.000 = 600": every written sum true, thousands separators read. */
const cdSums = (text: string) =>
  [...text.matchAll(/(\d[\d.,]*)\s*([−×])\s*(\d[\d.,]*)\s*=\s*(\d[\d.,]*\d|\d)/g)].map((m) => {
    const [x, y, z] = [m[1], m[3], m[4]].map((v) => Number(v.replace(/[.,](?=\d{3}\b)/g, '')));
    return (m[2] === '×' ? x * y : x - y) === z;
  });
/**
 * C and D talk about returns as uncertain, so a word for "return" is not a claim here. A claim is a guarantee, a
 * promise, "best" or "safe" that the text does not deny (plan L30 v2 section 5: narrowed by context, planted both
 * ways below). The quiz's wrong options are shown as wrong, so they are not read as the talk's claims.
 */
const CD_CLAIM =
  /\b(guarantee[sd]?|promis\w*|best|safe|garantid[oa]s?|garant[ei]\w*|promess\w*|melhor|seguro|garantizad[oa]s?|garantiza|mejor|segur[oa]|garantiert|Versprechen|verspricht|beste[nrsm]?)\b/i;
const CD_DENIALS =
  /(?:isn't guaranteed|is not guaranteed|does not guarantee|doesn't guarantee|não é garantido|não garante|no está garantizada|no garantiza|nicht garantiert|garantiert aber kein)/gi;
const cdClaim = (text: string) => text.replace(CD_DENIALS, ' ').match(CD_CLAIM)?.[0];
const shownTexts = (cat: { quiz: Record<string, unknown> }, correct: readonly number[]) => {
  const { quiz, ...rest } = cat as { quiz: { q1: Q; q2: Q } & Record<string, unknown> };
  const kept = [quiz.q1, quiz.q2].flatMap((q, i) => [
    q.question,
    q.explanation,
    q.options[correct[i]],
  ]);
  return [...all(rest), ...kept, ...all({ r: quiz.reflection, s: quiz.share })];
};
type Q = { question: string; options: string[]; explanation: string };

it('should tell a claim from a denial in C and D (planted both ways)', () => {
  expect(cdClaim('a return is guaranteed')).toBe('guaranteed');
  expect(cdClaim('the safest way to pay')).toBeUndefined(); // "safest" is not the word "safe"
  expect(cdClaim('this is the safe way to pay')).toBe('safe');
  expect(cdClaim("a return isn't guaranteed")).toBeUndefined();
  expect(cdClaim('Erträge sind nicht garantiert')).toBeUndefined();
  expect(cdClaim('o rendimento é garantido')).toBe('garantido');
  expect(cdClaim('o rendimento não é garantido')).toBeUndefined();
});

describe.each(SUPPORTED_LOCALES)('talks C and D in %s (plan L30)', (locale) => {
  const c = read(locale, `learn-${C}`);
  const d = read(locale, `learn-${D}`);

  it('should add up in C: 12,000 − 2,000 − 4,000 − 3,000 = 3,000, with the reserve kept outside the 12,000', () => {
    const [frame, reserve] = c.beat2.intro;
    // 12,000 available; 2,000 of bills; 4 × 1,000 of gaps; 6,000 left.
    expect(cdAmounts(locale, frame)).toEqual([12000, 2000, 1000, 4000, 2000, 6000]);
    expect(12000 - 2000 - 4 * 1000).toBe(6000);
    // A 5,000 reserve, 2,000 already set aside OUTSIDE the 12,000, 3,000 short, 3,000 left (Dot, L30 section 7).
    expect(cdAmounts(locale, reserve)).toEqual([5000, 2000, 12000, 3000, 3000, 3000]);
    expect(6000 - (5000 - 2000)).toBe(3000);
    const right = c.quiz.q1.options[LESSONS[C].blocks.quiz!.correctIndexes[0]];
    expect(cdAmounts(locale, right)).toEqual([3000]);
    expect(c.quiz.q1.explanation).toMatch(/12[.,]000 − 2[.,]000 − 4[.,]000 − 3[.,]000 = 3[.,]000/);
  });

  it('should add up in D: 12 × 550 = 6,600, 600 more; ten of 450 = 4,500, 500 more; 1,000 losing 10% is 900', () => {
    const [frame, income] = d.beat2.intro;
    const n = cdAmounts(locale, frame);
    expect(n.slice(0, 5)).toEqual([8000, 6000, 550, 6600, 600]);
    expect(12 * 550).toBe(6600);
    expect(n.slice(5)).toEqual([8000, 2000, 1400]);
    expect([8000 - 6000, 8000 - 12 * 550]).toEqual([2000, 1400]);
    expect(cdAmounts(locale, income)).toEqual([8000, 6600, 4000, 450, 4500, 500]);
    expect(10 * 450 - 4000).toBe(500);
    expect(cdAmounts(locale, d.beat3.introNoTool[0])).toEqual([1000, 900]);
    expect(1000 * 0.9).toBe(900);
    const right = d.quiz.q1.options[LESSONS[D].blocks.quiz!.correctIndexes[0]];
    expect(cdAmounts(locale, right)).toEqual([600]);
    expect(cdSums(d.quiz.q1.explanation)).toEqual([true, true]);
  });

  it('should keep the right answers on what they say: wait to confirm, and it depends', () => {
    const [, cq2] = LESSONS[C].blocks.quiz!.correctIndexes;
    const [, dq2] = LESSONS[D].blocks.quiz!.correctIndexes;
    expect(c.quiz.q2.options[cq2]).toMatch(/confirm|confirmar|bestätig|klar ist/i);
    expect(d.quiz.q2.options[dq2]).toMatch(/depend|hängt/i);
  });

  it('should make no promise, return claim or praise about money', () => {
    for (const text of [
      ...shownTexts(c, LESSONS[C].blocks.quiz!.correctIndexes),
      ...shownTexts(d, LESSONS[D].blocks.quiz!.correctIndexes),
    ])
      expect(cdClaim(text), text).toBeUndefined();
  });

  it("should end D's comparison with Talk 6's no-lending sentence, word for word", () => {
    const talk6 = read(locale, 'learn-clearing-debt').beat3.intro[1] as string;
    const sentence = talk6.slice(0, talk6.indexOf('.') + 1);
    expect(d.beat3.introNoTool.at(-1)).toBe(sentence);
    expect(d.beat3.intro.at(-1)).toBe(sentence);
  });

  it('should open calculator 12 in D now that its page is live, with its own tool sentence (plan L29 B3)', () => {
    expect(LESSONS[D].blocks.beat3Tool).toBe('payment-paths');
    // L30 v3's approved tool sentence, back once the tool is live (removed from the catalogue by #1208 until then).
    expect(d.beat3.intro).toHaveLength(d.beat3.introNoTool.length);
    expect(d.beat3.intro[1]).toMatch(
      /comparison tool|ferramenta de comparação|herramienta de comparación|Vergleichsrechner/i
    );
    // Only the tool sentence differs from the paper fallback: the same opening and the same no-lending line.
    expect(d.beat3.intro[0]).toBe(d.beat3.introNoTool[0]);
    expect(d.beat3.intro.at(-1)).toBe(d.beat3.introNoTool.at(-1));
    expect(d.beat3.toolTagline.length).toBeGreaterThan(10);
    expect(d.beat3.afterTool.length).toBeGreaterThan(10);
  });

  it('should give Talk 6 one quiet link to calculator 12 after its budget example, and no second panel', () => {
    const talk6 = Object.values(LESSONS).find((l) => l.id === 'clearing-debt')!;
    expect(talk6.blocks.beat3Tool).toBe('budget-example');
    expect(talk6.blocks.relatedTool).toBe('payment-paths');
    expect(
      Object.values(LESSONS)
        .filter((l) => l.blocks.relatedTool)
        .map((l) => l.id)
    ).toEqual(['clearing-debt']);
    expect(read(locale, 'learn-clearing-debt').beat3.relatedToolLink.length).toBeGreaterThan(10);
  });

  it('should link C to the live Emergency Fund page, with a fallback for when the link is unavailable', () => {
    expect(LESSONS[C].blocks.beat3Tool).toEqual({ link: 'emergency-fund' });
    expect(c.beat3.toolLink.length).toBeGreaterThan(10);
    expect(c.beat3.introNoTool).toHaveLength(2);
    expect(c.beat3.introNoTool[0]).toBe(c.beat3.intro[0]);
  });

  it('should promise no Practice journey, workbook or calculator that is not live', () => {
    // The one exception is the link to the third workbook, and only while the registry has it live (plan L34 PR 2).
    const withoutLink = (t: { beat3: Record<string, unknown> }) => ({
      ...t,
      beat3: Object.fromEntries(Object.entries(t.beat3).filter(([k]) => k !== 'resourceLink')),
    });
    const text = [...all(withoutLink(c)), ...all(withoutLink(d))].join(' ');
    // C's Practice sentence waits for the #470 journey (Dot, L30 section 7).
    expect(c.beat3.wrap.join(' ')).not.toMatch(
      /Prática|Practice|Práctica|Übungsmodus|créditos|credits|Guthaben/
    );
    expect(text).not.toMatch(
      /payment-paths|\/tools\/payment|workbook|e-book|cuaderno|Arbeitsheft/i
    );
  });

  it('should carry a resource link text exactly where the talk names a live resource', () => {
    for (const [id, t] of [
      [C, c],
      [D, d],
    ] as const) {
      const live = resourcePath(LESSONS[id].blocks.resource) !== null;
      const text = t.beat3.resourceLink;
      expect(typeof text === 'string' && text.length > 0, `${locale} ${id}`).toBe(live);
    }
  });

  it('should mirror each title from the card to the page', () => {
    const learn = read(locale, 'learn');
    expect(learn.arc[C].title).toBe(c.lesson.h1);
    expect(learn.arc[D].title).toBe(d.lesson.h1);
  });
});

describe('the second pair (plan L30)', () => {
  it('should pair C with D only, and keep A and B as they were', () => {
    expect(LESSONS[C].pair).toEqual({ next: D });
    expect(LESSONS[D].pair).toEqual({ prev: C });
    expect(LESSONS[A].pair).toEqual({ next: B });
    expect(LESSONS[B].pair).toEqual({ prev: A });
  });
});

describe('the audits that check every talk (audit of #1207)', () => {
  const read2 = (p: string) => readFileSync(path.resolve(__dirname, '../../../../', p), 'utf8');
  it('should send every live talk to the accessibility audit, and every extra talk to Lighthouse', () => {
    const pa11y = read2('.pa11yci.json');
    const lighthouse = read2('.lighthouserc.json');
    for (const talk of Object.values(LESSONS).filter((l) => l.status === 'live')) {
      expect(pa11y, talk.id).toContain(`"http://localhost:3000/en/learn/${talk.slug}"`);
      if (talk.kind === 'extra')
        expect(lighthouse, talk.id).toContain(`"http://localhost:3000/en/learn/${talk.slug}"`);
    }
  });
});

describe('no text ships before its feature (live check of #1207)', () => {
  it.each(SUPPORTED_LOCALES)(
    'should give every talk without a tool only the no-tool paragraphs in %s, never a tool text it cannot show',
    (locale) => {
      for (const talk of Object.values(LESSONS).filter((l) => l.blocks.beat3Tool === 'none')) {
        const cat = read(locale, talk.namespace);
        expect(cat.beat3.introNoTool, talk.id).toBeDefined();
        expect(cat.beat3.intro, talk.id).toBeUndefined();
        expect(cat.beat3.toolLink, talk.id).toBeUndefined();
      }
    }
  );
});
