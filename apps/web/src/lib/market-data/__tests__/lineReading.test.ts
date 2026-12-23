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
    ['a third decimal when two print the same', 4.903, 4.901, 'apart', 'above', 3],
    ['a fourth decimal when three print the same', 4.9012, 4.9014, 'apart', 'below', 4],
    ['"close" when four decimals still print the same', 4.90121, 4.90122, 'close', 'below', 2],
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
    expect(num(-0.00001, 'en-US', 4)).toBe('0.0000');
    expect(gapDigits(0.003)).toBe(3);
  });

  it('should keep a figure and its average on the same decimals', () => {
    const s = signalSlots(priced('REL-03', 'ACTIVE', 25000.4, 25000.1), 'en');
    expect([s.close, s.ema20]).toEqual(['25,000.4', '25,000.1']);
    const r = signalSlots(sig('REL-01', 'ACTIVE', { ratio: 16.1951, ema20: 16.1949 }), 'en');
    expect([r.ratio, r.ratioEma]).toEqual(['16.1951', '16.1949']);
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
        const slots = signalSlots(s, locale);
        if (key === 'exact.average') slots.side = slots.countsSide;
        const text = renderTemplate(edgeTpl.sentences[key][locale], slots, key);
        expect(text).not.toMatch(/[{}]|undefined| {2}/);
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
    const text = (id: string, values: Values) => {
      const slots = signalSlots(sig(id, 'INACTIVE', values), 'en');
      return renderTemplate(
        edgeTpl.sentences['exact.average'].en,
        { ...slots, side: slots.countsSide },
        id
      );
    };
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
    expect(beatKey(now, priced('MAC-02', 'ACTIVE', 4.88, 4.9))).toBe('movedRestrictive');
    expect(beatKey(now, priced('MAC-02', 'ACTIVE', 4.99, 5.1))).toBe('nowRestrictive');
    expect(depthKey(now, priced('MAC-02', 'ACTIVE', 4.99, 5.1))).toBe('restrictive');
    const eased = priced('MAC-02', 'ACTIVE', 4.8, 4.9);
    expect(beatKey(eased, priced('MAC-02', 'INACTIVE', 4.8, 4.7))).toBe('nowSupportive');
  });

  it('should leave out the earlier week of a dollar that stood on its average', () => {
    const soft = priced('MAC-01', 'ACTIVE', 121, 122, { rsi: 41 });
    expect(depthKey(soft, priced('MAC-01', 'INACTIVE', 122, 122))).toBe('supportive');
    expect(depthKey(soft, priced('MAC-01', 'INACTIVE', 123, 122))).toBe('freshSupportive');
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
  const edge = (signals: Record<string, any>, locale: string) => (key: string, id: string) =>
    renderTemplate(edgeTpl.sentences[key][locale], signalSlots(signals[id], locale), key);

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
      const lead = composeStateLead(ctx(s), stateTpl, 'en', null, true, edge(s, 'en'));
      expect(lead).toContain('This time we could not measure');
      expect(lead).toContain(says);
      expect(lead).not.toMatch(/tight|mixed|point the same way/);
      expect(groupSummary(ctx(s), 'macro_environment', 'en')).toContain(says);
      for (const locale of LOCALES)
        expect(composeStateLead(ctx(s), stateTpl, locale, null, true, edge(s, locale))).not.toMatch(
          /[{}]|undefined/
        );
    }
  });

  it('should put the exact cost of money into the lead and the detail, once each', () => {
    const s = byId(dollar, priced('MAC-02', 'INACTIVE', 4.9, 4.9), m2);
    const exact = 'The cost of money is exactly at its 20-week average of 4.90%.';
    const render = (id: string, locale: string, template: string, prior: any) =>
      renderTemplate(template, signalSlots((s as any)[id], locale, prior), id);
    const lead = composeStateLead(ctx(s), stateTpl, 'en', null, true, edge(s, 'en'));
    const depth = composeStateDepth(ctx(s), stateTpl, 'en', null, render, true, edge(s, 'en'));
    for (const text of [lead, depth]) expect(text.split(exact)).toHaveLength(2);
    expect(lead).not.toContain('above its');
    expect(depth).toContain('2.99% above its average');
  });

  it('should say on which side of its average the dollar is, also below it without weak strength', () => {
    const s = byId(priced('MAC-01', 'INACTIVE', 121, 122, { rsi: 61 }), money, m2);
    const render = (id: string, locale: string, template: string, prior: any) =>
      renderTemplate(template, signalSlots((s as any)[id], locale, prior), id);
    const text = composeStateDepth(ctx(s), stateTpl, 'en', null, render, true, edge(s, 'en'));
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
