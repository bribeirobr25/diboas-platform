/**
 * Sentences that stay true at the edge (docs #368, PR T; 5.1144 items 2 and 3, 5.1142).
 * The real figures choose the sentence and the decimals, never the printed ones, and choosing a
 * sentence never changes a state or a point. Figures here are invented.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  num,
  readLine,
  scoredEdgeKey,
  stateDepthEdgeKey,
  stateReadEdgeKey,
} from '../../../../scripts/market-refresh/lib/line-reading.mjs';
import {
  gapDigits,
  renderTemplate,
  signalSlots,
} from '../../../../scripts/market-refresh/lib/signal-slots.mjs';
import {
  beatKey,
  composeStateDepth,
  composeStateLead,
  depthKey,
} from '../../../../scripts/market-refresh/lib/state-lead.mjs';
import {
  edgeSentence,
  signalSentence,
  stateReadSentence,
} from '../../../../scripts/market-refresh/lib/card-sentences.mjs';
import { groupSummary } from '../../../../scripts/market-refresh/lib/group-summaries.mjs';
import { composePlainSummary } from '../../../../scripts/market-refresh/lib/plain-summary.mjs';

const TPL = join(__dirname, '../../../../scripts/market-refresh/templates');
const tpl = (f: string) => JSON.parse(readFileSync(join(TPL, f), 'utf8'));
const edgeTpl = tpl('edge-sentences.json');
const signalTpl = tpl('signal-sentences.json');
const stateTpl = tpl('state-beats.json');
const groupTpl = tpl('group-summaries.json');
const signalLabels = tpl('signal-labels.json');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

type Values = Record<string, number>;
const sig = (id: string, state: string, values: Values = {}) => ({ id, state, values });
/** A reading with its date, and one of the week before. */
const dated = (s: ReturnType<typeof sig>) => ({ ...s, anchor: '2026-12-18' });
const earlier = (s: ReturnType<typeof sig>) => ({ ...s, anchor: '2026-12-11' });
/** close/ema20 with the gap the engine derives from them. */
const priced = (id: string, state: string, close: number, ema20: number, more: Values = {}) =>
  sig(id, state, { close, ema20, gapPct: ((close - ema20) / ema20) * 100, ...more });

describe('readLine: the real figures decide', () => {
  it('should call equal figures exact, with no side', () => {
    expect(readLine(priced('MAC-02', 'INACTIVE', 4.9, 4.9))).toMatchObject({
      kind: 'exact',
      side: null,
    });
  });

  it.each([
    ['usual decimals when they already differ', 4.98, 4.907, 'apart', 'above', 2],
    ['"close", never a third decimal, when two print the same', 4.903, 4.901, 'close', 'above', 2],
    ['"close" on the lower side too', 4.9012, 4.9014, 'close', 'below', 2],
  ])('should use %s', (_name, close, ema20, kind, side, digits) => {
    expect(readLine(priced('MAC-02', 'ACTIVE', close, ema20))).toMatchObject({
      kind,
      side,
      digits,
    });
  });

  it('should compare the short-term pace with its floor of 10, which the sentence prints', () => {
    expect(readLine(sig('BTC-04', 'ACTIVE', { stochK: 10.3, threshold: 10 }))?.digits).toBe(1);
    expect(readLine(sig('BTC-04', 'INACTIVE', { stochK: 10 }))?.kind).toBe('exact');
  });

  it('should answer null for a measure without a line or without figures', () => {
    for (const s of [
      sig('MAC-03', 'ACTIVE', { mom: 1 }),
      sig('ETF-01', 'ACTIVE'),
      sig('MAC-02', 'ACTIVE'),
      null,
    ])
      expect(readLine(s)).toBeNull();
  });
});

describe('signalSlots: a printed figure never contradicts its sentence', () => {
  const print = (id: string, state: string, values: Values) =>
    renderTemplate(signalTpl[id][state].en, signalSlots(sig(id, state, values), 'en'), id);

  it('should not say "fell to 43 from 43"', () => {
    expect(print('BTC-03', 'INACTIVE', { rsiCurrent: 42.62, rsiPrev: 43.4 })).toContain(
      'fell to 42.6 from 43.4'
    );
  });

  it('should not print the dollar strength as 50 when it is under 50', () => {
    const s = priced('MAC-01', 'ACTIVE', 120, 122, { rsi: 49.7 });
    expect(signalSlots(s, 'en').rsi).toBe('49.7');
    expect(signalSlots(priced('MAC-01', 'INACTIVE', 120, 122, { rsi: 50 }), 'en').rsi).toBe('50');
    expect(signalSlots(priced('MAC-01', 'INACTIVE', 120, 122, { rsi: 78.3 }), 'en').rsi).toBe('78');
  });

  it('should never print a change as 0 or -0 when it is not zero', () => {
    const slots = (mom: number, roc12m: number) =>
      signalSlots(sig('MAC-03', 'INACTIVE', { mom, roc12m }), 'en');
    expect(slots(-0.3, -0.02)).toMatchObject({ momSigned: '-0.3', mom: '0.3', roc12m: '-0.02' });
    expect(slots(118.5, 5.89)).toMatchObject({ momSigned: '119', roc12m: '5.9' });
    expect(num(-0.00001, 'en-US', 2)).toBe('0.00');
    expect(gapDigits(0.03)).toBe(2);
  });

  it('should keep a figure and its average on the same decimals', () => {
    const s = signalSlots(priced('REL-03', 'ACTIVE', 25000.4, 25000.1), 'en');
    expect([s.close, s.ema20]).toEqual(['25,000.4', '25,000.1']);
    const r = signalSlots(sig('REL-01', 'ACTIVE', { ratio: 16.2, ema20: 16.1949 }), 'en');
    expect([r.ratio, r.ratioEma]).toEqual(['16.20', '16.19']);
  });
});

/** One invented week per edge sentence of the Bitcoin page: id, state, figures, key. */
const SCORED: [string, string, Values, string | null][] = [
  ['BTC-01', 'INACTIVE', { close: 60000, ema20: 60000 }, 'exact.average'],
  ['BTC-02', 'INACTIVE', { close: 60000, sma50: 60000 }, 'exact.average'],
  ['BTC-02', 'ACTIVE', { close: 60000.00002, sma50: 60000.00001 }, 'close.counts'],
  ['BTC-03', 'INACTIVE', { rsiCurrent: 43.2, rsiPrev: 43.2 }, 'exact.BTC-03'],
  ['BTC-03', 'ACTIVE', { rsiCurrent: 43.20002, rsiPrev: 43.20001 }, 'close.BTC-03.counts'],
  ['BTC-03', 'INACTIVE', { rsiCurrent: 43.20001, rsiPrev: 43.20002 }, 'close.BTC-03.adds_nothing'],
  ['BTC-04', 'INACTIVE', { stochK: 10, threshold: 10 }, 'exact.BTC-04'],
  ['BTC-04', 'ACTIVE', { stochK: 10.00001, threshold: 10 }, 'close.counts'],
  ['MAC-01', 'ACTIVE', { close: 122.20001, ema20: 122.20002, rsi: 41 }, 'close.MAC-01.counts'],
  // Without a point the dollar's own sentence states its whole condition and stays true.
  ['MAC-01', 'INACTIVE', { close: 122.2, ema20: 122.2, rsi: 41 }, null],
  ['MAC-02', 'INACTIVE', { close: 4.9, ema20: 4.9 }, 'exact.average'],
  ['MAC-02', 'INACTIVE', { close: 4.90002, ema20: 4.90001 }, 'close.adds_nothing'],
  ['MAC-03', 'ACTIVE', { roc12m: 5.9, mom: 0 }, null],
  ['REL-01', 'INACTIVE', { ratio: 16.195, ema20: 16.195 }, 'exact.average'],
  ['REL-03', 'ACTIVE', { close: 25103.7, ema20: 25000 }, null],
];

const STATE_KEYS = Object.keys(edgeTpl.sentences).filter((k) => k.endsWith('.state'));

describe('edge sentences', () => {
  it('should reach every one of the 17, and render each in four languages', () => {
    const seen = new Set<string>();
    for (const [id, state, values, key] of SCORED) {
      const s = sig(id, state, values);
      const before = JSON.stringify(s);
      expect(scoredEdgeKey(s), `${id} ${state}`).toBe(key);
      if (!key) continue;
      seen.add(key);
      for (const locale of LOCALES) {
        const text = signalSentence(s, locale, { signalTpl, edgeTpl });
        expect(text).not.toMatch(/[{}]|undefined| {2}/);
        // The row really shows the edge sentence: its words, up to the first figure.
        expect(text.startsWith(edgeTpl.sentences[key][locale].split('{')[0])).toBe(true);
      }
      // Picking a sentence reads the engine's record; it never writes a state or a point.
      expect(JSON.stringify(s)).toBe(before);
    }
    const state: [ReturnType<typeof sig>, string][] = [
      [priced('MAC-01', 'INACTIVE', 122.2, 122.2, { rsi: 41 }), 'exact.MAC-01.state'],
      [priced('MAC-01', 'ACTIVE', 122.20001, 122.20002, { rsi: 41 }), 'close.MAC-01.state'],
      [priced('MAC-02', 'INACTIVE', 4.9, 4.9), 'exact.MAC-02.state'],
      [priced('MAC-02', 'ACTIVE', 4.90001, 4.90002), 'close.MAC-02.state'],
      [sig('MAC-03', 'ACTIVE', { roc12m: 5.9, mom: 0 }), 'exact.MAC-03.state'],
      [sig('MAC-03', 'INACTIVE', { roc12m: 5.9, mom: -0.00001 }), 'close.MAC-03.state'],
    ];
    for (const [s, key] of state) {
      expect(stateDepthEdgeKey(s)).toBe(key);
      seen.add(key);
      for (const locale of LOCALES)
        expect(
          renderTemplate(edgeTpl.sentences[key][locale], signalSlots(s, locale), key)
        ).not.toMatch(/[{}]|undefined/);
    }
    const missing = Object.keys(edgeTpl.sentences).filter((k) => k.startsWith('missing.'));
    expect([...seen, ...missing].sort()).toEqual(Object.keys(edgeTpl.sentences).sort());
    expect(Object.keys(edgeTpl.sentences)).toHaveLength(17);
  });

  it('should name the side that adds points in the exact sentence', () => {
    const text = (id: string, values: Values) =>
      signalSentence(sig(id, 'INACTIVE', values), 'en', { signalTpl, edgeTpl });
    expect(text('MAC-02', { close: 4.9, ema20: 4.9 })).toContain('at 4.90%');
    expect(text('MAC-02', { close: 4.9, ema20: 4.9 })).toContain('only below that average');
    expect(text('BTC-01', { close: 60000, ema20: 60000 })).toContain('at $60,000');
    expect(text('REL-01', { ratio: 16.195, ema20: 16.195 })).toContain('only above that average');
  });

  it('should use the row sentences of the market-conditions page only where they are needed', () => {
    expect(stateReadEdgeKey(priced('MAC-02', 'INACTIVE', 4.9, 4.9))).toBe('exact.MAC-02.state');
    expect(stateReadEdgeKey(priced('MAC-01', 'INACTIVE', 122.20002, 122.20001))).toBeNull();
    expect(stateReadEdgeKey(priced('MAC-02', 'INACTIVE', 4.98, 4.91))).toBeNull();
    expect(STATE_KEYS).toHaveLength(6);
  });
});

describe('what may be called a move', () => {
  const now = priced('MAC-02', 'INACTIVE', 4.98, 4.91);

  it('should not call a week after a missing reading a change', () => {
    const gone = sig('MAC-02', 'UNAVAILABLE');
    expect(beatKey(now, gone)).toBe('holdRestrictive');
    expect(depthKey(now, gone)).toBe('restrictive');
  });

  it('should say "rose" only when the figure rose, not when its average fell', () => {
    const today = dated(now);
    expect(beatKey(today, earlier(priced('MAC-02', 'ACTIVE', 4.88, 4.9)))).toBe('movedRestrictive');
    expect(beatKey(today, earlier(priced('MAC-02', 'ACTIVE', 4.99, 5.1)))).toBe('nowRestrictive');
    expect(depthKey(today, earlier(priced('MAC-02', 'ACTIVE', 4.99, 5.1)))).toBe('restrictive');
    const eased = dated(priced('MAC-02', 'ACTIVE', 4.8, 4.9));
    expect(beatKey(eased, earlier(priced('MAC-02', 'INACTIVE', 5, 4.9)))).toBe('movedSupportive');
    expect(beatKey(eased, earlier(priced('MAC-02', 'INACTIVE', 4.8, 4.7)))).toBe('nowSupportive');
  });

  it('should leave out the earlier week of a dollar that stood on its average', () => {
    const soft = dated(priced('MAC-01', 'ACTIVE', 121, 122, { rsi: 41 }));
    expect(depthKey(soft, earlier(priced('MAC-01', 'INACTIVE', 122, 122)))).toBe('supportive');
    expect(depthKey(soft, earlier(priced('MAC-01', 'INACTIVE', 123, 122)))).toBe('freshSupportive');
  });
});

describe('the market conditions, whole', () => {
  const byId = (a: object, b: object, c: object) => ({ 'MAC-01': a, 'MAC-02': b, 'MAC-03': c });
  const dollar = priced('MAC-01', 'INACTIVE', 125.88, 122.22, { rsi: 78 });
  const money = priced('MAC-02', 'INACTIVE', 4.98, 4.91);
  const m2 = sig('MAC-03', 'ACTIVE', { roc12m: 5.9, mom: 118 });
  const ctx = (signals: Record<string, any>) => ({
    byId: signals,
    groupTotals: {
      macro_environment: Object.values(signals).filter((s) => s.state === 'ACTIVE').length,
    },
    groupTpl,
    signalLabels,
    edgeTpl,
  });

  it('should name what could not be measured instead of calling conditions tight or mixed', () => {
    const gone = (id: string) => sig(id, 'UNAVAILABLE');
    const cases = [
      {
        s: byId(gone('MAC-01'), gone('MAC-02'), { ...m2, state: 'INACTIVE' }),
        says: 'So we do not say here whether money conditions are helping.',
      },
      { s: byId(dollar, gone('MAC-02'), m2), says: 'this is helping: the money in circulation.' },
      {
        s: byId(gone('MAC-01'), gone('MAC-02'), gone('MAC-03')),
        says: 'could not measure the dollar, the cost of money and the money in circulation',
      },
    ];
    for (const { s, says } of cases) {
      const lead = composeStateLead(ctx(s), stateTpl, 'en', null, true);
      expect(lead).toContain('This time we could not measure');
      expect(lead).toContain(says);
      expect(lead).not.toMatch(/tight|mixed|point the same way/);
      expect(groupSummary(ctx(s), 'macro_environment', 'en')).toContain(says);
      for (const locale of LOCALES)
        expect(composeStateLead(ctx(s), stateTpl, locale, null, true)).not.toMatch(
          /[{}]|undefined/
        );
    }
  });

  it('should put the exact cost of money into the lead and the detail, once each', () => {
    const s = byId(dollar, priced('MAC-02', 'INACTIVE', 4.9, 4.9), m2);
    const exact = 'The cost of money is exactly at its 20-week average of 4.90%.';
    const render = (id: string, locale: string, template: string, prior: any) =>
      renderTemplate(template, signalSlots((s as any)[id], locale, prior), id);
    const lead = composeStateLead(ctx(s), stateTpl, 'en', null, true);
    const depth = composeStateDepth(ctx(s), stateTpl, 'en', null, render, true);
    for (const text of [lead, depth]) expect(text.split(exact)).toHaveLength(2);
    expect(lead).not.toContain('above its');
    expect(depth).toContain('2.99% above its average');
  });

  it('should say on which side of its average the dollar is, also below it without weak strength', () => {
    const s = byId(priced('MAC-01', 'INACTIVE', 121, 122, { rsi: 61 }), money, m2);
    const render = (id: string, locale: string, template: string, prior: any) =>
      renderTemplate(template, signalSlots((s as any)[id], locale, prior), id);
    const text = composeStateDepth(ctx(s), stateTpl, 'en', null, render, true);
    expect(text).toContain('0.82% below its average');
  });

  it("should not call Bitcoin's comparisons weak when one could not be measured", () => {
    const rel = (a: string, b: string, c: string) => ({
      byId: { 'REL-01': sig('REL-01', a), 'REL-02': sig('REL-02', b), 'REL-03': sig('REL-03', c) },
      groupTotals: { relative_strength: 0 },
      groupTpl,
      signalLabels,
      edgeTpl,
    });
    expect(
      groupSummary(rel('UNAVAILABLE', 'INACTIVE', 'INACTIVE'), 'relative_strength', 'en')
    ).toContain('could not be measured this time');
    expect(
      groupSummary(rel('INACTIVE', 'INACTIVE', 'INACTIVE'), 'relative_strength', 'en')
    ).toContain('weak');
  });
});

describe('nothing left to watch', () => {
  it.each(LOCALES)('should leave the watching sentence out in %s', (locale) => {
    const plainTpl = tpl('plain-summaries.json');
    for (const regimeCode of Object.keys(plainTpl).filter((k) => k !== '_comment')) {
      for (const day of ['01', '08', '15']) {
        const text = composePlainSummary(
          {
            plainTpl,
            phrases: { watching: {} },
            regimeCode,
            computedAt: `2026-12-${day}`,
            signals: [],
            opener: '',
          },
          locale
        );
        expect(text).toMatch(/^\p{Lu}[^:]*: .*\p{Ll}\.$/u);
        expect(text).not.toMatch(/[{}]|:\s*\.|watching|observando|Lo que observamos|achten/);
      }
    }
  });
});

describe('the row a reader sees', () => {
  const ABOVE = { en: 'above', 'pt-BR': 'acima', es: 'por encima', de: 'über' } as const;
  const BELOW = { en: 'below', 'pt-BR': 'abaixo', es: 'por debajo', de: 'unter' } as const;
  const has = (text: string, word: string) =>
    new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'u').test(text);

  // Written by hand from the scoring rules: seven measures add points above their line, two below.
  it.each([
    ['BTC-01', ABOVE],
    ['BTC-02', ABOVE],
    ['REL-01', ABOVE],
    ['REL-02', ABOVE],
    ['REL-03', ABOVE],
    ['MAC-02', BELOW],
  ])('%s, exactly on its line, should name the side that adds points', (id, words) => {
    const values = { close: 50, ema20: 50, sma50: 50, ratio: 50 };
    for (const locale of LOCALES) {
      const text = signalSentence(sig(id, 'INACTIVE', values), locale, { signalTpl, edgeTpl });
      const other = words === ABOVE ? BELOW : ABOVE;
      expect(has(text, words[locale]), `${id} ${locale}: ${text}`).toBe(true);
      expect(has(text, other[locale]), `${id} ${locale}: ${text}`).toBe(false);
    }
  });

  it("should write a Bitcoin price in each language's dollar format", () => {
    const s = sig('BTC-01', 'INACTIVE', { close: 60000, ema20: 60000 });
    const text = (l: string) => signalSentence(s, l, { signalTpl, edgeTpl });
    expect(text('en')).toContain('$60,000');
    expect(text('pt-BR')).toContain('US$ 60.000');
    for (const l of ['es', 'de']) expect(text(l)).toContain('60.000 $');
  });

  it('should use the "only just" sentence on the soft dollar\'s row, and the exact one for money', () => {
    const row = (s: any) => stateReadSentence(s, 'en', { stateTpl, edgeTpl });
    const soft = priced('MAC-01', 'ACTIVE', 122.20001, 122.20002, { rsi: 41 });
    expect(row(soft)).toBe(edgeSentence(soft, 'close.MAC-01.state', 'en', edgeTpl));
    expect(row(priced('MAC-02', 'INACTIVE', 4.9, 4.9))).toContain('exactly at its 20-week average');
    expect(row(priced('MAC-02', 'INACTIVE', 4.98, 4.91))).toContain('above its 20-week average');
  });

  it('should show decimals when the short-term pace is close to its floor', () => {
    const s = sig('BTC-04', 'ACTIVE', { stochK: 10.3, threshold: 10 });
    expect(signalSentence(s, 'en', { signalTpl, edgeTpl })).toContain('at 10.3, above its floor');
  });

  it.each([
    ['BTC-01', { close: 60000, ema20: 60000.02 }],
    ['BTC-02', { close: 58000.123446, sma50: 58000.123456 }],
    ['MAC-01', { close: 120.00004, ema20: 120.00007, rsi: 41 }],
  ])("should quote no gap when %s's would print as zero", (id, values) => {
    const state = id === 'MAC-01' ? 'ACTIVE' : 'INACTIVE';
    const s = sig(id, state, values);
    expect(readLine(s)?.kind).toBe('close');
    expect(signalSentence(s, 'en', { signalTpl, edgeTpl })).not.toMatch(/0\.0+%/);
  });

  it('should show money with two decimals or none', () => {
    const s = { ...priced('BTC-01', 'ACTIVE', 9000.4, 8999.6), anchor: '2026-11' };
    expect(signalSentence(s, 'en', { signalTpl, edgeTpl })).toMatch(/\$9,000\.40.*\$8,999\.60/);
  });
});

describe('the detail paragraph in a week the dollar turned', () => {
  const at = (s: object, anchor: string, anchorKind = 'weekly') => ({ ...s, anchor, anchorKind });
  const depth = (now: any, prior: any, locale = 'en') =>
    composeStateDepth(
      { byId: { [now.id]: now }, edgeTpl },
      stateTpl,
      locale,
      { [now.id]: prior },
      (id: string, l: string, template: string, before: any) =>
        renderTemplate(template, signalSlots(now, l, before), id),
      true
    );
  const soft = priced('MAC-01', 'ACTIVE', 121.5, 122, { rsi: 41 });
  const before = priced('MAC-01', 'INACTIVE', 122.5, 122, { rsi: 61 });

  it('should give each week its own side and its own gap, in every language', () => {
    const sides = {
      en: ['below', 'above'],
      'pt-BR': ['abaixo', 'acima'],
      es: ['por debajo', 'por encima'],
      de: ['unter', 'über'],
    };
    for (const locale of LOCALES) {
      const text = depth(at(soft, '2026-12-18'), at(before, '2026-12-11'), locale);
      const [now, then] = sides[locale].map((w) =>
        text.search(new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'u'))
      );
      expect(now, `${locale}: ${text}`).toBeGreaterThan(-1);
      expect(then, `${locale}: ${text}`).toBeGreaterThan(now);
    }
    expect(depth(at(soft, '2026-12-18'), at(before, '2026-12-11'))).toContain('a week earlier');
  });

  it('should say "only just" instead of a gap of 0.00', () => {
    const near = priced('MAC-01', 'INACTIVE', 122.004, 122, { rsi: 61 });
    expect(depth(near, null)).toContain('only just above its 20-week average');
  });

  it('should say "a week earlier" and "this week" only when the READINGS are a week apart', () => {
    const now = at(soft, '2026-09-25');
    const old = at(before, '2026-09-11');
    expect(beatKey(now, old)).toBe('nowSupportive');
    expect(depthKey(now, old)).toBe('supportive');
    expect(depth(now, old)).not.toContain('a week earlier');
    // An earlier reading without its date is no evidence of a week either.
    expect(beatKey(now, before)).toBe('nowSupportive');
    expect(beatKey(now, at(before, '2026-09-18'))).toBe('movedSupportive');
    // M2 is monthly: two different months may lie between two runs, and its words name no week.
    const m2 = (state: string, day: string) => at(sig('MAC-03', state), day, 'monthly');
    expect(beatKey(m2('ACTIVE', '2026-11'), m2('INACTIVE', '2026-10'))).toBe('movedSupportive');
  });

  it('should quote the earlier interest rate only when two decimals tell it apart', () => {
    const then = (close: number) => earlier(priced('MAC-02', 'INACTIVE', close, close - 0.001));
    const now = dated(priced('MAC-02', 'ACTIVE', 4.1, 4.12));
    expect(depth(now, then(4.15))).toContain('a week earlier it was 4.15%');
    // 4.104 prints like today's 4.10, and 4.121 like today's average of 4.12.
    for (const same of [4.104, 4.121]) expect(depth(now, then(same))).not.toContain('earlier');
  });
});

/**
 * Two decimals at most, and words where they would show an equality that is not there
 * (founder, 2026-12-23, #1114).
 */
describe('two decimals at most, then words', () => {
  const row = (s: any, l: string) => signalSentence(s, l, { signalTpl, edgeTpl });
  const read = (s: any, l: string) => stateReadSentence(s, l, { stateTpl, edgeTpl });
  const detail = (s: any, l: string, prior: any = null) =>
    composeStateDepth(
      { byId: { [s.id]: s }, edgeTpl },
      stateTpl,
      l,
      prior && { [s.id]: prior },
      (id: string, locale: string, template: string, before: any) =>
        renderTemplate(template, signalSlots(s, locale, before), id),
      true
    );
  const inAll = (s: any, words: Record<string, string>, texts = [row, read, detail]) => {
    for (const l of LOCALES)
      for (const say of texts) expect(say(s, l), `${s.id} ${l}`).toContain(words[l]);
  };
  const dollar = (rsi: number, state = 'ACTIVE') => priced('MAC-01', state, 99, 100, { rsi });
  const money = (roc12m: number, mom = 0.1, state = 'ACTIVE') =>
    sig('MAC-03', state, { roc12m, mom });

  it("should put the dollar's strength beside 50 in words, on both sides, and 50 as 50", () => {
    inAll(dollar(49.99999), {
      en: '(RSI) of just under 50',
      'pt-BR': 'em pouco menos de 50',
      es: 'en poco menos de 50',
      de: 'von knapp unter 50',
    });
    inAll(dollar(50.00001, 'INACTIVE'), {
      en: 'just over 50',
      'pt-BR': 'em pouco mais de 50',
      es: 'en poco más de 50',
      de: 'knapp über 50',
    });
    for (const l of LOCALES) {
      expect(detail(dollar(50, 'INACTIVE'), l)).toMatch(/ 50\.$/);
      expect(detail(dollar(50, 'INACTIVE'), l)).not.toMatch(/just|pouco|poco|knapp/);
      expect(detail(dollar(49.97), l)).toMatch(/49[.,]97/);
    }
  });

  it('should say in words that the money in circulation grew very little in a year', () => {
    inAll(
      money(0.00001),
      {
        en: 'is very slightly larger than a year ago',
        'pt-BR': 'está só um pouquinho maior do que 12 meses atrás',
        es: 'es muy ligeramente mayor que hace un año',
        de: 'liegt im Jahresvergleich nur minimal höher',
      },
      [row, read]
    );
    const grew = {
      en: 'grew very slightly',
      'pt-BR': 'cresceu muito pouco em 12 meses',
      es: 'creció muy poco en un año',
      de: 'ist im Jahresvergleich nur minimal gewachsen',
    };
    inAll(money(0.00001), grew, [detail]);
    inAll(money(0.00001, -0.1, 'INACTIVE'), grew);
    inAll(money(0.00001, 0.00001), grew, [detail]);
  });

  it('should tell a very small fall from a rise, and from no change at all', () => {
    inAll(money(-0.00001, 0.1, 'INACTIVE'), {
      en: 'shrank very slightly',
      'pt-BR': 'encolheu muito pouco em 12 meses',
      es: 'bajó muy poco en un año',
      de: 'ist im Jahresvergleich nur minimal geschrumpft',
    });
    inAll(money(0, 0.1, 'INACTIVE'), {
      en: 'did not change',
      'pt-BR': 'não mudou em 12 meses',
      es: 'no cambió en un año',
      de: 'hat sich im Jahresvergleich nicht verändert',
    });
    inAll(money(-0.02, 0.1, 'INACTIVE'), {
      en: '-0.02%',
      'pt-BR': '-0,02%',
      es: '-0,02%',
      de: '-0,02%',
    });
  });

  it('should keep a month without change in a year too small to print', () => {
    expect(detail(money(0.00001, 0), 'en')).toMatch(/grew very slightly .* change of 0 billion/);
    expect(detail(money(5.9, 0), 'en')).toContain('unchanged in the month');
  });

  it("should not quote last week's dollar gap when it prints like today's on the same side", () => {
    // The strength turned, not the side: 0.301% and 0.304% below both print as 0.30%.
    const now = dated(priced('MAC-01', 'INACTIVE', 121.6328, 122, { rsi: 50.4 }));
    const then = (close: number) => earlier(priced('MAC-01', 'ACTIVE', close, 122, { rsi: 49 }));
    expect(detail(now, 'en', then(121.629))).not.toContain('earlier');
    expect(detail(now, 'en', then(121.5))).toContain('a week earlier it was 0.41% below it');
    const above = earlier(priced('MAC-01', 'INACTIVE', 122.3672, 122, { rsi: 61 }));
    const soft = dated(priced('MAC-01', 'ACTIVE', 121.6328, 122, { rsi: 41 }));
    expect(detail(soft, 'en', above)).toContain('a week earlier it was 0.30% above it');
  });

  it("should not print the dollar's average as its price when they differ", () => {
    const flat = (close: number) => priced('MAC-01', 'INACTIVE', close, 122.2, { rsi: 61 });
    inAll(
      flat(122.2001),
      {
        en: 'average is very slightly lower and its strength',
        'pt-BR': 'semanas é só um pouquinho menor e o medidor',
        es: 'semanas es muy ligeramente menor y su indicador',
        de: 'Durchschnitt liegt nur ganz knapp darunter und sein',
      },
      [row, read]
    );
    inAll(
      flat(122.1999),
      {
        en: 'very slightly higher',
        'pt-BR': 'pouquinho maior',
        es: 'muy ligeramente mayor',
        de: 'darüber',
      },
      [row, read]
    );
    expect(row(flat(122.2), 'en')).toContain('is at 122.20; its 20-week average is 122.20 and');
    expect(row(flat(125), 'de')).toContain('Durchschnitt liegt bei 122,20 und');
  });

  it('should never print a third decimal or a false zero, near any line, on either side', () => {
    const steps = [1e-7, 0.0001, 0.003, 0.0049, 0.0051, 0.02, 0.4, 0.6, 3];
    const moves = [0, ...steps, ...steps.map((d) => -d)];
    const near = (id: string, state: string, d: number): Values => {
      if (id === 'BTC-02') return { close: 60000 + d, sma50: 60000, gapPct: d / 600 };
      if (id === 'BTC-03') return { rsiCurrent: 43 + d, rsiPrev: 43 };
      if (id === 'BTC-04') return { stochK: 10 + d, threshold: 10 };
      if (id === 'MAC-03') return { roc12m: d, mom: state === 'ACTIVE' ? Math.abs(d) : d };
      if (id.startsWith('REL-0') && id !== 'REL-03') return { ratio: 2 + d, ema20: 2 };
      const line = { 'BTC-01': 60000, 'MAC-01': 122, 'MAC-02': 4.9, 'REL-03': 25000 }[id]!;
      return { close: line + d, ema20: line, rsi: 50 + d };
    };
    let seen = 0;
    for (const id of Object.keys(signalTpl).filter((k) => !['_comment', 'ETF-01'].includes(k))) {
      const below = ['MAC-01', 'MAC-02'].includes(id);
      for (const d of moves) {
        const state = (below ? d < 0 : d > 0) ? 'ACTIVE' : 'INACTIVE';
        const s = { ...dated(sig(id, state, near(id, state, d))), anchorKind: 'weekly' };
        const back = state === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        const prior = earlier(sig(id, back, near(id, back, -d || 0.7)));
        for (const l of LOCALES) {
          const texts = [row(s, l)];
          if (id.startsWith('MAC-')) texts.push(read(s, l), detail(s, l), detail(s, l, prior));
          for (const text of texts) {
            const at = `${id} ${state} ${d} ${l}: ${text}`;
            expect(text, at).not.toMatch(l === 'en' ? /\.\d{3}/ : /,\d{3}/);
            expect(text, at).not.toMatch(/(?<![\d.,])-?0(?:[.,]0+)?%/);
            // Below: the ratio beside its average, and the month's change in M2.
            const [, a, b] = /([\d.,]+)[^\d]+20[^\d]+([\d.,]+)\./.exec(text) ?? [];
            if (id.startsWith('REL-0') && a && d) expect(a, at).not.toBe(b);
            if (d) expect(text, at).not.toMatch(/(?<![\d.,])-?0 (?:billion|bilh|mil mill|Mrd)/);
            seen += 1;
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(1000);
  });
});
