/** The Learn area's list and its search (docs #412): complete, in four languages, and it finds what readers ask for. */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import { leaks, readSource, sourceFiles } from '@/test/browserImports';
import { SHIPPED_TOOLS } from '@/lib/tools';
import { FEATURED, featuredFor, featuredPicture } from '../featured';
import { findEntries, LIBRARY_TOPICS, offeredTopics, readQuestion, writeQuestion } from '../find';
import { LIBRARY, LIBRARY_STORIES } from '../library';
import { loadLibrary } from '../libraryTexts';
import { getSeriesLessons } from '../registry';
import { QUESTIONS } from './questions';

const LEARN = path.resolve(__dirname, '../../../app/[locale]/(landing)/learn');
const load = Object.fromEntries(
  await Promise.all(SUPPORTED_LOCALES.map(async (l) => [l, await loadLibrary(l)]))
) as Record<SupportedLocale, Awaited<ReturnType<typeof loadLibrary>>>;
const ask = (l: SupportedLocale, q: string, topic = '') => {
  const { entries, messages } = load[l];
  const names = Object.fromEntries(
    LIBRARY_TOPICS.map((t) => [t, messages[`learn-library.topics.${t}`]])
  ) as Record<(typeof LIBRARY_TOPICS)[number], string>;
  return findEntries(
    entries,
    readQuestion(new URLSearchParams({ q, topic })),
    names,
    messages['learn-library.smallWords']
  ).map((e) => `${e.kind}:${e.id}`);
};

describe('the list', () => {
  it('should hold every talk, every story page and every tool once', () => {
    const ids = (kind: string) => LIBRARY.filter((i) => i.kind === kind).map((i) => i.id);
    expect(ids('talk')).toEqual(getSeriesLessons().map((t) => t.id));
    expect(ids('talk')).toHaveLength(7);
    expect(ids('tool')).toEqual([...SHIPPED_TOOLS]);
    const areas = ['[lesson]', 'conversations', 'stories'];
    const pages = readdirSync(LEARN, { withFileTypes: true })
      .filter((f) => f.isDirectory() && !areas.includes(f.name))
      .map((f) => `/learn/${f.name}`);
    expect(pages.length).toBeGreaterThanOrEqual(6);
    expect(LIBRARY_STORIES.map((s) => s.href).sort()).toEqual(pages.sort());
  });

  it.each(SUPPORTED_LOCALES)('should have every text of every entry in %s', (l) => {
    const { entries } = load[l];
    expect(entries).toHaveLength(LIBRARY.length);
    for (const e of entries)
      for (const text of [e.title, e.body, e.label, e.words.trim()])
        expect(text, `${e.kind}:${e.id}`).toMatch(/^[^{}]{3,}$/);
    expect(new Set(entries.map((e) => e.title)).size).toBe(entries.length);
  });

  it('should call four stories timelines, on their cards and when they are featured', async () => {
    const timelines = ['bitcoin-history', 'gold-history', 'payment-history', 'financial-crises'];
    const marked = load.en.entries.filter((e) => e.timeline).map((e) => e.id);
    expect(marked).toEqual(timelines);
    for (const { from } of FEATURED) {
      const { featured } = await loadLibrary('en', new Date(from));
      expect(featured.length).toBeGreaterThan(0);
      for (const f of featured)
        expect(f.timeline, `${from} ${f.id}`).toBe(timelines.includes(f.id));
    }
  });

  it('should send the browser no texts it does not show', () => {
    const { browserMessages } = load.en;
    expect(browserMessages['learn-library.search.label']).toBe('Search Learn');
    const others = Object.keys(browserMessages).filter((k) =>
      /^(?!learn-library\.)|\.(words|kindWords|toolLines|seo)\b/.test(k)
    );
    expect(others).toEqual([]);
  });

  it('should keep the list and the stories out of browser code', () => {
    const server = (_: string, f?: string) =>
      !!f && /lib\/learn\/(library|libraryTexts|featured)\.ts$/.test(f);
    expect(leaks(sourceFiles, readSource, server)).toEqual([]);
  }, 20_000);

  // The area pages have no search. With a thirteenth talk or story, give that page `LearnFinder` (plan L12, docs #412).
  it('should hold no more talks or stories than their pages show without a search', () => {
    expect(getSeriesLessons().length).toBeLessThanOrEqual(12);
    expect(LIBRARY_STORIES.length).toBeLessThanOrEqual(12);
  });
});

describe('the search', () => {
  it.each(SUPPORTED_LOCALES.flatMap((l) => QUESTIONS[l].map((x) => [l, x.q, x.must] as const)))(
    'should find in %s for "%s"',
    (l, q, must) => {
      const found = ask(l, q);
      for (const id of must) expect(found).toContain(id);
      expect(found.length).toBeLessThan(LIBRARY.length);
    }
  );

  it('should pass over capitals, accents and small words, and need every other word', () => {
    expect(ask('pt-BR', 'INFLACAO')).toEqual(ask('pt-BR', 'inflação'));
    expect(ask('pt-BR', 'inflacao').length).toBeGreaterThan(0);
    expect(ask('en', 'the gold')).toEqual(ask('en', 'gold'));
    expect(ask('en', 'gold retirement')).toEqual([]);
    expect(ask('en', 'xyzzy')).toEqual([]);
    // The beginning of a word is enough, its middle is not.
    expect(ask('en', 'gol')).toContain('story:gold-history');
    expect(ask('en', 'old')).not.toContain('story:gold-history');
  });

  it('should put what is found only through its topic last', () => {
    const found = ask('en', 'debt');
    expect(found[0]).toBe('talk:clearing-debt');
    // First in the library, but it says "debt" only in its topic, "Debt and interest".
    expect(found.indexOf('talk:compound-interest')).toBeGreaterThan(0);
  });

  it('should take other forms of a word only when the word itself brings nothing', () => {
    // "meta" (goal) is no other form of "metal", which the gold story holds.
    expect(ask('pt-BR', 'metal')).toEqual(['story:gold-history']);
    expect(ask('en', 'pensions')).toEqual(['tool:retirement']);
    expect(ask('en', 'goldsmiths')).toEqual([]);
    expect(ask('en', 'taxes')).toEqual([]);
  });

  it('should narrow by topic, and offer only topics with two entries or more', () => {
    const buying = ask('en', '', 'buying');
    expect(buying).toContain('story:gold-history');
    expect(buying).not.toContain('tool:card-fees');
    expect(offeredTopics(load.en.entries)).toEqual([
      'planning',
      'saving',
      'debt',
      'buying',
      'payments',
      'digital',
    ]);
  });
});

describe('what each entry says of itself', () => {
  it('should have its topic, chosen by hand', () => {
    expect(LIBRARY.map(({ id, topic }) => `${id}: ${topic}`)).toEqual([
      'compound-interest: debt',
      'money-objective: planning',
      'pay-yourself-first: saving',
      'ten-percent: planning',
      'seventy-percent: planning',
      'clearing-debt: debt',
      'putting-it-together: planning',
      'bitcoin-history: digital',
      'gold-history: buying',
      'payment-history: payments',
      'financial-crises: debt',
      'monetary-reforms: buying',
      'franklin-compound-interest: debt',
      'growth-is-not-a-straight-line: saving',
      'hyperinflation-history: buying',
      'germany-hyperinflation-1923: buying',
      'dollar-role-scenarios: buying',
      'stablecoins: digital',
      'phone-banking: payments',
      'money-jobs: planning',
      'compound-interest: debt',
      'retirement: saving',
      'goal-savings: planning',
      'inflation-impact: buying',
      'currency-depreciation: buying',
      'emergency-fund: saving',
      'time-to-target: planning',
      'card-fees: payments',
      'idle-cash: saving',
      'asset-history: saving',
    ]);
  });

  it('should number the talks from one', () => {
    const talks = load.en.entries.filter((e) => e.kind === 'talk').map((e) => e.label);
    expect(talks[0]).toMatch(/^Talk 1 of 7 /);
    expect(talks[6]).toMatch(/^Talk 7 of 7 /);
  });

  it('should find a year', () => {
    expect(ask('en', '1923')[0]).toBe('story:germany-hyperinflation-1923');
  });
});

describe('a search without a word', () => {
  it('should find nothing, not everything', () => {
    for (const signs of ['?', '€', '%', '🙂', '...']) expect(ask('en', signs), signs).toEqual([]);
  });
});

describe('the question as text', () => {
  const read = (text: string) => readQuestion(new URLSearchParams(text));
  it('should come back as it was written', () => {
    for (const question of [
      { q: 'Zins & Zeit', topic: '' as const, page: 1 },
      { q: '', topic: 'debt' as const, page: 1 },
      { q: 'saving', topic: 'saving' as const, page: 2 },
    ])
      expect(read(writeQuestion(question))).toEqual(question);
    expect(writeQuestion({ q: '  ', topic: '', page: 1 })).toBe('');
  });

  it('should pass over what it does not know', () => {
    expect(read('topic=nonsense&page=-3')).toEqual({ q: '', topic: '', page: 1 });
    expect(read('page=1e9').page).toBe(1);
    expect(read(`q=${'a'.repeat(500)}`).q).toHaveLength(80);
    // "Clear filters" without scripts.
    expect(read('q=gold&topic=debt&clear=1')).toEqual({ q: '', topic: '', page: 1 });
  });
});

describe('the featured stories', () => {
  const day = (d: string) => new Date(`${d}T12:00:00Z`);
  const lists = [
    { from: '2027-01-08', stories: ['bitcoin-history'] },
    { from: '2026-12-25', stories: ['gold-history', 'gold-history', 'monetary-reforms'] },
  ] as const;

  it('should take the newest list whose day has come, whatever the order', () => {
    expect(featuredFor(day('2026-12-24'), lists)).toEqual([]);
    expect(featuredFor(day('2026-12-25'), lists)).toEqual(['gold-history', 'monetary-reforms']);
    expect(featuredFor(new Date('2027-01-07T23:59:59Z'), lists)).toHaveLength(2);
    expect(featuredFor(new Date('2027-01-08T00:00:00Z'), lists)).toEqual(['bitcoin-history']);
    expect(featuredFor(day('2027-01-09'), [...lists].reverse())).toEqual(['bitcoin-history']);
  });

  it('should show five at most', () => {
    const stories = LIBRARY_STORIES.map((s) => s.id);
    expect(stories.length).toBeGreaterThan(5);
    expect(featuredFor(day('2027-01-01'), [{ from: '2026-01-01', stories }])).toHaveLength(5);
  });

  it('should be written with real days, each its own', () => {
    for (const { from } of FEATURED)
      expect(new Date(`${from}T00:00:00Z`).toISOString().slice(0, 10)).toBe(from);
    expect(new Set(FEATURED.map((f) => f.from)).size).toBe(FEATURED.length);
    expect(featuredFor(day('2026-12-25')).length).toBeGreaterThan(0);
  });

  it('should be written with one to five different stories, each list soon after the one before', () => {
    const days = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86_400_000;
    FEATURED.forEach(({ from, stories }, i) => {
      expect(stories.length, from).toBeGreaterThan(0);
      expect(stories.length, from).toBeLessThanOrEqual(5);
      expect(new Set(stories).size, from).toBe(stories.length);
      // The newest stands on top. A wrong year would hide a list for good.
      const before = FEATURED[i + 1];
      if (!before) return expect(from).toBe('2026-12-25');
      expect(days(from, before.from), from).toBeGreaterThan(0);
      expect(days(from, before.from), from).toBeLessThan(120);
    });
  });

  it('should open every list with a story that has a picture, and leave out Bitcoin', () => {
    for (const { from, stories } of FEATURED) {
      expect(featuredFor(day(from)), from).toEqual(stories);
      expect(featuredPicture(stories[0]), from).toBeTruthy();
      // It has its own place in the menu.
      expect(stories, from).not.toContain('bitcoin-history');
    }
  });

  it.each(SUPPORTED_LOCALES)(
    'should describe every picture in %s and name its licence where it has one',
    async (l) => {
      const all = await Promise.all(FEATURED.map(({ from }) => loadLibrary(l, day(from))));
      expect(all.map((list) => list.featured.map((f) => f.id))).toEqual(
        FEATURED.map((f) => f.stories)
      );
      const featured = all.flatMap((list) => list.featured);
      for (const { picture, id } of featured) {
        if (!picture) continue;
        expect(picture.alt, id).toMatch(/ /);
        // A picture has its holder's credit; a drawing says instead that it is one.
        expect(Boolean(picture.credit), id).toBe(!picture.label);
        expect(picture.credit ?? picture.label, id).toMatch(/ /);
        if (picture.licence) {
          expect(picture.licenceName).toMatch(/CC BY-SA 3\.0/);
          expect(picture.changes).toMatch(/Wikimedia Commons/);
        }
      }
      const byId = Object.fromEntries(featured.map((f) => [f.id, f.picture]));
      expect(byId['germany-hyperinflation-1923']?.licence).toBeTruthy();
      expect(byId['gold-history']?.file).toBe('/assets/gold-history/egypt-necklace.webp');
      expect(byId['payment-history']?.label).toBe(
        {
          en: 'Original editorial illustration (not a historical image)',
          'pt-BR': 'Ilustração editorial original (não é uma imagem histórica)',
          es: 'Ilustración editorial original (no es una imagen histórica)',
          de: 'Eigene redaktionelle Illustration (keine historische Aufnahme)',
        }[l]
      );
      expect(byId['financial-crises']?.file).toBe('/assets/financial-crises/london-1866.svg');
      expect(byId['growth-is-not-a-straight-line']).toBeNull();
    }
  );

  it('should have no picture for Bitcoin, whose files come with its sync', () => {
    expect(featuredPicture('bitcoin-history')).toBeNull();
  });
});
