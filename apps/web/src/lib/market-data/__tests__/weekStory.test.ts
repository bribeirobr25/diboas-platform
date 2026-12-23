/**
 * WEEK-STORY-1: which sentence each kind of week gets (docs #368, PR L; plan §5.2 and §9.1), and
 * which movement may never be told. Every case is a rule with its own figures: nothing here reads
 * the week's data, because this folder's tests gate the weekly run.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bitcoinStory,
  checkStoryOverrides,
  conditionFigure,
  conditionsStory,
  monthBefore,
  pointChanges,
  priceSentence,
  weekDates,
} from '../../../../scripts/market-refresh/lib/week-story.mjs';
import { ema, sma } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';
import { MM2_SCORE_FRAGMENT } from '@/lib/market/viewRegistry';

const tpl = (f: string) =>
  JSON.parse(
    readFileSync(join(__dirname, '../../../../scripts/market-refresh/templates', f), 'utf8')
  );
const storyTpl = tpl('week-story.json');
const edgeTpl = tpl('edge-sentences.json');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

type Signal = {
  id: string;
  state: string;
  weight: number;
  anchorKind: string;
  anchor: string;
  values: Record<string, number>;
};
const WEIGHT: Record<string, number> = { 'BTC-01': 2, 'BTC-02': 2, 'ETF-01': 2 };
const signal = (
  id: string,
  state: string,
  anchor: string,
  values: Record<string, number>
): Signal => ({
  id,
  state,
  weight: WEIGHT[id] ?? 1,
  anchorKind: id.startsWith('BTC') || id === 'MAC-03' ? 'monthly' : 'weekly',
  anchor,
  values,
});

/** A week in which nothing changes: every figure moves a little and stays on its side. */
const NOW = '2027-01-15';
const BEFORE = '2027-01-08';
const MONTH = '2026-12-01';
const now = (): Signal[] => [
  signal('BTC-01', 'INACTIVE', MONTH, { close: 45000, ema20: 74000 }),
  signal('BTC-02', 'INACTIVE', MONTH, { close: 45000, sma50: 64000 }),
  signal('BTC-03', 'INACTIVE', MONTH, { rsiCurrent: 40, rsiPrev: 43 }),
  signal('BTC-04', 'ACTIVE', MONTH, { stochK: 28, threshold: 10 }),
  signal('MAC-01', 'INACTIVE', NOW, { close: 125.4, ema20: 122.2, rsi: 70 }),
  signal('MAC-02', 'ACTIVE', NOW, { close: 4.9, ema20: 4.95 }),
  signal('MAC-03', 'ACTIVE', '2026-11-01', { roc12m: 5.9, mom: 80 }),
  signal('ETF-01', 'INACTIVE', NOW, { positives: 1 }),
  signal('REL-01', 'INACTIVE', NOW, { ratio: 12.4, ema20: 16.2 }),
  signal('REL-02', 'INACTIVE', NOW, { ratio: 1.84, ema20: 2.56 }),
  signal('REL-03', 'INACTIVE', NOW, { close: 23712, ema20: 25100 }),
];
const FIGURES_BEFORE: Record<string, Record<string, number>> = {
  'REL-03': { close: 24000, ema20: 25200 },
  'MAC-01': { close: 125.1, ema20: 122, rsi: 69 },
};
const before = (): Signal[] =>
  now().map((s) => ({
    ...s,
    anchor: s.anchorKind === 'weekly' ? BEFORE : s.anchor,
    values: { ...(FIGURES_BEFORE[s.id] ?? s.values) },
  }));

type Edit = Partial<Record<string, Partial<Omit<Signal, 'id'>>>>;
const edited = (list: Signal[], edit: Edit = {}) =>
  list.map((s) => ({ ...s, ...edit[s.id], values: { ...s.values, ...edit[s.id]?.values } }));
const MONTHS_BEFORE = {
  'BTC-01': { close: 60000 },
  'BTC-02': { close: 60000 },
  'BTC-04': { stochK: 6 },
};
const PRICE = {
  from: { date: BEFORE, usd: 50000 },
  to: { date: NOW, usd: 45000 },
  changePct: -10,
};
interface Week {
  now?: Edit;
  before?: Edit;
  noPrior?: boolean;
  etfDataChange?: string | null;
  weekPrice?: typeof PRICE | null;
}
const context = (week: Week = {}) => ({
  signals: edited(now(), week.now),
  priorById: week.noPrior
    ? null
    : Object.fromEntries(edited(before(), week.before).map((s) => [s.id, s])),
  storyTpl,
  edgeTpl,
  weekPrice: week.weekPrice === undefined ? PRICE : week.weekPrice,
  monthBefore: MONTHS_BEFORE,
  etfDataChange: week.etfDataChange ?? null,
});
const READ = {
  opener: 'Our score stays at 2 of 14.',
  standing: 'For now, our reading is hostile.',
  phrases: ['whether A', 'whether B'],
};
const bitcoin = (week: Week = {}, locale = 'en') => bitcoinStory(context(week), READ, locale);

/** The template a sentence was made from: every slot may hold anything, and only one may fit. */
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KEYS: { key: string; re: RegExp }[] = [];
const collect = (node: Record<string, unknown>, path: string) => {
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string') {
      if (k === 'en')
        KEYS.push({
          key: path,
          re: new RegExp(
            v
              .split(/\{\w+\}/)
              .map(escape)
              .join('(.+?)')
          ),
        });
    } else if (v && typeof v === 'object') collect(v as never, path ? `${path}.${k}` : k);
  }
};
collect(
  {
    moved: storyTpl.moved,
    points: storyTpl.points,
    others: storyTpl.join.others,
    edge: edgeTpl.sentences,
  },
  ''
);
const keysIn = (text: string) =>
  KEYS.map(({ key, re }) => ({ key, at: text.search(re) }))
    .filter((k) => k.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((k) => k.key);

const toMac02Off: Week = {
  now: { 'MAC-02': { state: 'INACTIVE', values: { close: 4.98, ema20: 4.91 } } },
};
const relOn = { 'REL-03': { state: 'ACTIVE', values: { close: 25500, ema20: 25100 } } };
const december = { anchor: '2026-11-01' };

/** The weeks of plan §9.1, each with the sentences its "what moved" part must be made of. */
const WEEKS: [week: string, input: Week, expected: string[]][] = [
  ['no point changes while Bitcoin falls 10%', {}, ['moved.market.down', 'moved.money.flat']],
  ['the score falls', toMac02Off, ['points.MAC-02.stops']],
  ['the score rises', { now: relOn }, ['points.REL-03.begins']],
  [
    'two changes that cancel out',
    { now: { ...toMac02Off.now, ...relOn } },
    ['points.MAC-02.stops', 'points.REL-03.begins'],
  ],
  [
    'three changes: the heaviest first, then the page order',
    {
      now: { ...toMac02Off.now, ...relOn, 'ETF-01': { state: 'ACTIVE', values: { positives: 3 } } },
    },
    ['points.ETF-01.begins', 'points.MAC-02.stops', 'others'],
  ],
  [
    'a new month, both long averages at once',
    {
      now: {
        'BTC-01': { state: 'ACTIVE', values: { close: 80000 } },
        'BTC-02': { state: 'ACTIVE', values: { close: 80000 } },
      },
      before: { 'BTC-01': december, 'BTC-02': december },
    },
    ['points.BTC-01.begins', 'points.BTC-02.beginsAlso'],
  ],
  [
    'a new month, both long averages lost at once',
    {
      now: { 'BTC-01': { values: { ema20: 46000 } }, 'BTC-02': { values: { sma50: 46000 } } },
      before: {
        'BTC-01': { state: 'ACTIVE', ...december },
        'BTC-02': { state: 'ACTIVE', ...december },
      },
    },
    ['points.BTC-01.stops', 'points.BTC-02.stopsAlso'],
  ],
  [
    'a new month, the pace stops rising',
    { before: { 'BTC-03': { state: 'ACTIVE', anchor: '2026-11-01' } } },
    ['points.BTC-03.stops'],
  ],
  [
    'the pace stops rising but prints the same number',
    {
      now: { 'BTC-03': { values: { rsiCurrent: 42.996, rsiPrev: 42.999 } } },
      before: { 'BTC-03': { state: 'ACTIVE', anchor: '2026-11-01' } },
    },
    ['edge.close.BTC-03.adds_nothing'],
  ],
  [
    'the same month read twice, with a revised history',
    { before: { 'BTC-03': { state: 'ACTIVE' } } },
    ['moved.market.down', 'moved.money.flat'],
  ],
  [
    'our ETF data came back in the same week as a change',
    {
      ...toMac02Off,
      now: { ...toMac02Off.now, 'ETF-01': { state: 'ACTIVE', values: { positives: 3 } } },
      etfDataChange: 'return',
    },
    ['points.MAC-02.stops'],
  ],
  [
    'a measure had no reading a week ago',
    { ...toMac02Off, before: { 'MAC-02': { state: 'UNAVAILABLE' } } },
    ['moved.market.down'],
  ],
  [
    'a missed run: the readings are 14 days apart',
    {
      ...toMac02Off,
      before: { 'MAC-02': { anchor: '2027-01-01' }, 'REL-03': { anchor: '2027-01-01' } },
    },
    [],
  ],
  [
    'two runs with the same close',
    { ...toMac02Off, before: { 'MAC-02': { anchor: NOW }, 'REL-03': { anchor: NOW } } },
    [],
  ],
  ['no earlier run the score is compared with', { ...toMac02Off, noPrior: true }, []],
  [
    'a figure that fell while its measure stopped for being too high',
    { now: { 'MAC-02': { state: 'INACTIVE', values: { close: 4.85, ema20: 4.8 } } } },
    ['moved.market.down', 'moved.money.down'],
  ],
  [
    'a figure only just past its average',
    { now: { 'REL-03': { state: 'ACTIVE', values: { close: 25100.004, ema20: 25100 } } } },
    ['moved.market.up', 'moved.money.flat'],
  ],
  [
    'an unnamed near tie beside another change: left to its row, and said to have changed',
    {
      now: {
        'BTC-01': { state: 'ACTIVE', values: { close: 80001, ema20: 80000 } },
        'BTC-02': { state: 'ACTIVE', values: { close: 80001 } },
      },
      before: { 'BTC-01': december, 'BTC-02': december },
    },
    ['points.BTC-02.begins', 'others'],
  ],
  [
    'only an unnamed near tie, of a measure the steady figures do not show',
    { now: { 'REL-01': { state: 'ACTIVE', values: { ratio: 16.2001 } } } },
    ['moved.market.down', 'moved.money.flat', 'others'],
  ],
  [
    'the fastest gauge stops, but the revised month before is on the same side of its floor',
    {
      now: { 'BTC-04': { state: 'INACTIVE', values: { stochK: 8 } } },
      before: { 'BTC-04': { state: 'ACTIVE', ...december } },
    },
    ['moved.market.down', 'moved.money.flat', 'others'],
  ],
  [
    'money in circulation begins to grow by less than can be shown',
    {
      now: { 'MAC-03': { values: { roc12m: 0.004, mom: 3 } } },
      before: { 'MAC-03': { state: 'INACTIVE', anchor: '2026-10-01' } },
    },
    ['moved.market.down', 'moved.money.flat', 'others'],
  ],
  [
    'a figure that stops counting a hair above its average: "no longer below" is still true',
    { now: { 'MAC-02': { state: 'INACTIVE', values: { close: 4.950001, ema20: 4.95 } } } },
    ['points.MAC-02.stops'],
  ],
  [
    'a figure exactly on its average stops counting',
    { now: { 'MAC-02': { state: 'INACTIVE', values: { close: 4.95, ema20: 4.95 } } } },
    ['points.MAC-02.stops'],
  ],
];

describe('WEEK-STORY-1: what moved, for every kind of week', () => {
  it.each(WEEKS)('should tell %s', (_name, week, expected) => {
    const { happened } = bitcoin(week);
    // The price, what keeps it apart from the reading, what moved, the score.
    const moved = happened.slice(2, -1).join(' ');
    expect(keysIn(moved)).toEqual(expected);
    expect(happened).toHaveLength(expected.length ? 4 : 3);
    expect(happened.at(-1)).toBe(`${READ.opener} ${READ.standing}`);
  });

  it('should have a sentence, whole in every language, for each measure that begins or stops', () => {
    const on: Record<string, Partial<Signal>> = {
      'BTC-01': { values: { close: 80000 } },
      'BTC-02': { values: { close: 80000 } },
      'BTC-03': { values: { rsiCurrent: 50, rsiPrev: 43 } },
      'BTC-04': { values: { stochK: 28 } },
      'MAC-01': { values: { close: 120, rsi: 41 } },
      'MAC-02': { values: { close: 4.8 } },
      'MAC-03': { values: { roc12m: 5.9, mom: 80 } },
      'ETF-01': { values: { positives: 3 } },
      'REL-01': { values: { ratio: 17 } },
      'REL-02': { values: { ratio: 2.9 } },
      'REL-03': { values: { close: 25500 } },
    };
    const off: Record<string, Partial<Signal>> = {
      'BTC-04': { values: { stochK: 5 } },
      'MAC-02': { values: { close: 4.98 } },
      'MAC-03': { values: { roc12m: 5.1, mom: -20 } },
    };
    for (const [direction, edits] of [
      ['begins', on],
      ['stops', off],
    ] as const) {
      for (const { id, values } of now()) {
        const begins = direction === 'begins';
        // The figure crossed by moving that way itself.
        const from = Object.fromEntries(
          Object.entries(values).map(([k, v]) => [
            k,
            k === 'close' || k === 'ratio' ? v * (begins === id.startsWith('MAC') ? 1.2 : 0.8) : v,
          ])
        );
        if (!begins && !id.startsWith('MAC'))
          for (const k of ['close', 'ratio']) if (from[k]) from[k] = values[k] * 1.3;
        const week: Week = {
          now: { [id]: { state: begins ? 'ACTIVE' : 'INACTIVE', ...edits[id] } },
          before: {
            [id]: {
              state: begins ? 'INACTIVE' : 'ACTIVE',
              values: from,
              ...(id.startsWith('BTC')
                ? december
                : id === 'MAC-03'
                  ? { anchor: '2026-10-01' }
                  : {}),
            },
          },
        };
        const ctx = context(week);
        ctx.monthBefore = begins
          ? { ...MONTHS_BEFORE, 'BTC-01': { close: 40000 }, 'BTC-02': { close: 40000 } }
          : { ...MONTHS_BEFORE, 'BTC-04': { stochK: 20 } };
        const [text] = [bitcoinStory(ctx, READ, 'en').happened.slice(2, -1).join(' ')];
        expect(keysIn(text), `${id} ${direction}: "${text}"`).toEqual([
          `points.${id}.${direction}`,
        ]);
        for (const locale of LOCALES) {
          const told = bitcoinStory(ctx, READ, locale).happened.slice(2, -1).join(' ');
          expect(told, `${id} ${direction} ${locale}`).toMatch(/^\p{Lu}.*\.$/u);
          expect(told, `${id} ${direction} ${locale}`).not.toMatch(/[{}]|undefined|NaN| {2}/);
        }
      }
    }
  });

  it('should never call a monthly change a change "in a week"', () => {
    for (const [id, both] of Object.entries(storyTpl.points)) {
      if (!id.startsWith('BTC') && id !== 'MAC-03') continue;
      for (const text of Object.values(both as object).flatMap((t) => Object.values(t as object)))
        expect(text).not.toMatch(/week|semana|Woche|\{change\}/i);
    }
  });

  it('should say "still at" only for figures that print the same', () => {
    const small = bitcoin({ now: { 'MAC-02': { values: { close: 4.903, ema20: 4.95 } } } })
      .happened[2];
    expect(small).toContain('is still at 4.90%, as it was a week earlier.');
  });

  it('should print the month before on its own side of the floor of 10', () => {
    const week = {
      now: { 'BTC-04': { state: 'INACTIVE', values: { stochK: 5 } } },
      before: { 'BTC-04': { state: 'ACTIVE', ...december } },
    };
    const ctx = { ...context(week), monthBefore: { 'BTC-04': { stochK: 10.3 } } };
    expect(bitcoinStory(ctx, READ, 'en').happened[2]).toContain('is at 5, after 10.3 the month');
  });

  it('should never print a sentence that says "this measure" without naming it', () => {
    const generic = ['close.counts', 'close.adds_nothing', 'exact.average'];
    for (const locale of LOCALES)
      for (const [, week] of WEEKS)
        for (const key of generic)
          expect(bitcoin(week, locale).happened.join(' ')).not.toContain(
            edgeTpl.sentences[key][locale].split('{')[0]
          );
  });

  it('should give the ETF count of a week earlier, not of now', () => {
    const { happened } = bitcoin({
      now: { 'ETF-01': { state: 'ACTIVE', values: { positives: 3 } } },
      before: { 'ETF-01': { values: { positives: 2 } } },
    });
    expect(happened[2]).toContain('in 3 of the last 4 full weeks; a week earlier it was 2.');
  });

  it('should name the changes heaviest first, and none while our ETF data changed', () => {
    const week = { now: { ...toMac02Off.now, 'ETF-01': { state: 'ACTIVE' } } };
    const ids = (w: Week) => pointChanges(context(w)).map((c: { signal: Signal }) => c.signal.id);
    expect(ids(week)).toEqual(['ETF-01', 'MAC-02']);
    for (const etfDataChange of ['pause', 'return', 'gap', 'back'])
      expect(ids({ ...week, etfDataChange })).toEqual(['MAC-02']);
  });
});

describe('WEEK-STORY-1: the price', () => {
  const say = (changePct: number, usd: number, locale = 'en') =>
    priceSentence(
      { from: { date: BEFORE, usd: 50000 }, to: { date: NOW, usd }, changePct },
      storyTpl,
      locale
    );

  it('should say which way it went, with one decimal, and none for a whole number', () => {
    expect(say(-10, 45000)).toBe(
      'Between January 8 and 15, Bitcoin fell 10%, from US$50,000 to US$45,000.'
    );
    expect(say(2.46, 51230)).toBe(
      'Between January 8 and 15, Bitcoin rose 2.5%, from US$50,000 to US$51,230.'
    );
    expect(say(2.96, 51480)).toContain('rose 3%');
    expect(say(-10, 45000, 'de')).toContain('um 10% gefallen, von 50.000 auf 45.000 US-Dollar');
  });

  it('should say it hardly changed below 0.05%, and show one price when both print the same', () => {
    expect(say(0.04, 50020)).toContain('hardly changed: it went from US$50,000 to US$50,020.');
    expect(say(0.0004, 50000.2)).toMatch(/hardly changed: US\$50,000\.$/);
    expect(say(0.05, 50025)).toContain('rose 0.1%');
  });

  it('should say there is no confirmed price, never that it held', () => {
    for (const locale of LOCALES) {
      const story = bitcoin({ weekPrice: null }, locale);
      expect(story.happened[0]).toBe(storyTpl.price.none[locale]);
      expect(story.card[0]).toBe(storyTpl.price.none[locale]);
      expect(story.price_day).toBeNull();
    }
    expect(bitcoin().price_day).toBe(NOW);
  });

  it('should write the dates in the order of each language', () => {
    const on = (a: string, b: string) =>
      LOCALES.map((l) => Object.values(weekDates(a, b, l)).join(' | '));
    expect(on('2026-12-11', '2026-12-18')).toEqual([
      'December 11 | 18',
      '11 | 18 de dezembro',
      '11 | 18 de diciembre',
      '11. | 18. Dezember',
    ]);
    expect(on('2026-12-25', '2027-01-01')).toEqual([
      'December 25 | January 1',
      '25 de dezembro | 1º de janeiro',
      '25 de diciembre | 1 de enero',
      '25. Dezember | 1. Januar',
    ]);
  });
});

describe('WEEK-STORY-1: the rest of the story', () => {
  it('should watch two phrases and say that nobody knows, or have no such part', () => {
    expect(bitcoin().watching).toBe(
      'We are keeping an eye on whether A, and whether B. We do not know what will happen.'
    );
    expect(bitcoinStory(context(), { ...READ, phrases: [] }, 'en').watching).toBeNull();
    const one = bitcoinStory(context(), { ...READ, phrases: ['whether A'] }, 'en');
    expect(one.watching).toBeNull();
    expect(one.card.join(' ')).not.toContain('whether A'); // the page and its card, or neither
  });

  it('should carry no score number on a card, and say when our own data changed', () => {
    for (const locale of LOCALES)
      for (const etfDataChange of [null, 'pause', 'return', 'gap', 'back']) {
        const { card } = bitcoin({ ...toMac02Off, etfDataChange }, locale);
        expect(card).toHaveLength(etfDataChange ? 4 : 3);
        for (const line of card) expect(line).not.toMatch(MM2_SCORE_FRAGMENT);
        if (etfDataChange) expect(card[2]).toBe(storyTpl.card[etfDataChange][locale]);
      }
  });

  const read = {
    lead: 'The lead.',
    opening: 'The opening.',
    phrases: ['whether A', 'whether B'],
    depth: () => 'M2 sentence.',
  };
  it('should tell the changed condition, or else always the dollar and the cost of money', () => {
    const steady = conditionsStory(context(), read, 'en');
    expect(keysIn(steady.happened[1])).toEqual(['moved.dollar.up', 'moved.money.flat']);
    expect(steady.card).toEqual(['The opening.', 'What we are watching: whether A.']);
    const changed = conditionsStory(context(toMac02Off), read, 'en');
    expect(changed.happened).toEqual([
      'The lead.',
      'The cost of money in the US rose from 4.90% to 4.98% in a week.',
    ]);
    expect(changed.card[1]).toBe(changed.happened[1]);
    const m2 = conditionsStory(
      context({ before: { 'MAC-03': { state: 'INACTIVE', anchor: '2026-10-01' } } }),
      read,
      'en'
    );
    expect(m2.happened[1]).toBe('M2 sentence.');
  });

  it('should never put a score or a point on the market-conditions page', () => {
    for (const locale of LOCALES) {
      const all = conditionsStory(context(toMac02Off), read, locale);
      const text = [...all.happened, all.watching, ...all.card].join(' ');
      expect(text).not.toMatch(MM2_SCORE_FRAGMENT);
      expect(text).not.toMatch(/\bpoints?\b|\bpontos?\b|\bpuntos?\b|\bPunkte?\b/i);
    }
  });

  it('should show each condition with its figure, the month too when money is not growing', () => {
    const by = Object.fromEntries(now().map((s) => [s.id, s]));
    expect(conditionFigure(by['MAC-01'], storyTpl, 'en')).toBe('125.40 (20-week average: 122.20)');
    expect(conditionFigure(by['MAC-02'], storyTpl, 'en')).toBe('4.90% (20-week average: 4.95%)');
    expect(conditionFigure(by['MAC-03'], storyTpl, 'en')).toBe('5.9% over the year (November)');
    const falling = { ...by['MAC-03'], state: 'INACTIVE', values: { roc12m: 5.1, mom: -20 } };
    expect(conditionFigure(falling, storyTpl, 'en')).toBe(
      '5.1% over the year, -20 billion dollars in the month (November)'
    );
    expect(conditionFigure({ ...by['MAC-01'], state: 'UNAVAILABLE' }, storyTpl, 'en')).toBeNull();
    const still = { ...by['MAC-03'], values: { roc12m: 0.004, mom: 3 } };
    expect(conditionFigure(still, storyTpl, 'en')).toBeNull(); // never "0.00% over the year"
  });
});

describe('WEEK-STORY-1: corrections by hand', () => {
  const story = { happened: ['A.'], card: ['B.'], watching: null, price_day: null };
  it('should accept a whole story, alone or with the text it is made from', () => {
    checkStoryOverrides({
      'story.en': story,
      'stateView.story.de': story,
      'signal.MAC-01.en': 'x',
    });
    checkStoryOverrides({ 'summary.plain.en': 'x', 'story.en': story });
    checkStoryOverrides({ 'stateView.lead.es': 'x', 'stateView.story.es': story });
  });
  it.each([
    [{ 'story.en': 'a text' }],
    [{ 'story.en': { ...story, card: [] } }],
    [{ 'story.en': { ...story, price_day: undefined } }],
    [{ 'stateView.story.en': { ...story, watching: 1 } }],
    [{ 'summary.plain.en': 'x' }],
    [{ 'summary.plain.en': 'x', 'story.de': story }],
    [{ 'stateView.lead.pt-BR': 'x', 'story.pt-BR': story }],
  ])('should stop at %j', (overrides) => {
    expect(() => checkStoryOverrides(overrides)).toThrow(/override/);
  });
});

describe('WEEK-STORY-1: the month before, from the same series', () => {
  const months = Array.from({ length: 60 }, (_, i) => ({
    ym: new Date(Date.UTC(2022, i, 1)).toISOString().slice(0, 10),
    close: 20000 + i * 500,
  }));
  const last = months.at(-1)!;

  it('should compute it from the series the reading ends', () => {
    const closes = months.slice(0, -1).map((m) => m.close);
    const found = monthBefore(months, { anchor: last.ym, values: { close: last.close } })!;
    expect(found['BTC-01']).toEqual({ close: closes.at(-1), ema20: ema(closes, 20) });
    expect(found['BTC-02'].sma50).toBe(sma(closes, 50));
  });

  it('should give nothing when the series is not the one the reading was made of', () => {
    expect(monthBefore(months, { anchor: last.ym, values: { close: 1 } })).toBeNull();
    expect(monthBefore(months, { anchor: '2030-01-01', values: { close: last.close } })).toBeNull();
    expect(monthBefore(months, undefined)).toBeNull();
  });
});
