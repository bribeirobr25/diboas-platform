/**
 * The ETF-01 pause switch (lib/etf-suspension.mjs). It is off since plan MP-12 and stays the
 * rollback, so every rule below is proven with the switch turned on through the route's own
 * parameter. Rules only, never the committed data (5.478).
 *
 *   1. While on, ETF-01 is UNAVAILABLE/suspended and worth 0 points, whatever the data say.
 *   2. Weights, bands and the 14-point scale are untouched (no renormalisation).
 *   3. The panel says why, and the pause alone caps confidence at MODERATE.
 *   4. A pause is dated to itself: never to an earlier pause.
 *   5. The opener separates the data effect from what the other signals did, both when a pause
 *      starts and when it ends.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ETF01_SUSPENSION,
  suspendedEtfSignal,
  isSuspendedEtf,
} from '../../../../scripts/market-refresh/lib/etf-suspension.mjs';
import { resolveEtfSignals } from '../../../../scripts/market-refresh/lib/market-sources.mjs';
import { toEtfWeekly } from '../../../../scripts/market-refresh/lib/etf-weekly.mjs';
import { simulatedSummary } from '../../../../scripts/market-refresh/simulate-next-week.mjs';
import { archiveSignals } from '../../../../scripts/market-refresh/lib/archive.mjs';
import { scoreSignals } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';
import { deriveDataStatus } from '../../../../scripts/market-refresh/lib/data-status.mjs';
import { selectSignalTemplate } from '../../../../scripts/market-refresh/lib/template-select.mjs';
import { planWeeklyOpener } from '../../../../scripts/market-refresh/lib/weekly-opener.mjs';
import { cycleCoverage } from '../../../../scripts/market-refresh/lib/coverage.mjs';
import { groupSummary } from '../../../../scripts/market-refresh/lib/group-summaries.mjs';
import { applyReadTimeFreshness } from '../../analytics-sdk/freshness';
import { ETF_FLOW_SOURCE_ID } from '../../market/constants';
import { coverageNotes } from '../../market/presentationState';
import type { DataStatus } from '../../analytics-sdk/types';

const TPL_DIR = join(__dirname, '../../../../scripts/market-refresh/templates');
const tpl = (f: string) => JSON.parse(readFileSync(join(TPL_DIR, f), 'utf8'));
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

const AT = new Date('2026-10-20T08:00:00Z');
const ON = { active: true };
const healthy = toEtfWeekly(simulatedSummary('positive', AT.getTime()), 'a'.repeat(40));

describe('ETF-01 suspension — the engine route', () => {
  it('should be off by a dated decision', () => {
    expect(ETF01_SUSPENSION).toEqual({ active: false, decidedOn: '2026-12-22' });
    expect(resolveEtfSignals(healthy, AT)[0].state).toBe('ACTIVE');
  });

  it('should score UNAVAILABLE/suspended while on, whatever the data say', () => {
    for (const record of [healthy, null]) {
      const [sig] = resolveEtfSignals(record, AT, ON);
      expect(sig).toMatchObject({ state: 'UNAVAILABLE', anchor: null });
      expect(sig.values.variant).toBe('suspended');
      expect(isSuspendedEtf(sig)).toBe(true);
    }
  });

  it('should award 0 points through the archive seam and keep the variant', () => {
    const [rec] = archiveSignals([suspendedEtfSignal()]);
    expect(rec).toMatchObject({ points: 0, weight: 2 });
    expect(rec.values.variant).toBe('suspended');
  });
});

describe('ETF-01 suspension — the scale is unchanged', () => {
  const sig = (id: string, state: string, weight: number) => ({ id, state, weight });
  const others = (state: string) => ({
    btc: [
      sig('BTC-01', state, 2),
      sig('BTC-02', state, 2),
      sig('BTC-03', state, 1),
      sig('BTC-04', state, 1),
    ],
    macro: [sig('MAC-01', state, 1), sig('MAC-02', state, 1), sig('MAC-03', state, 1)],
    rel: [sig('REL-01', state, 1), sig('REL-02', state, 1), sig('REL-03', state, 1)],
  });

  it('should keep the 14-point bands: every other signal ACTIVE reaches 12, still Very Favorable', () => {
    const { score, band, groupTotals } = scoreSignals({
      ...others('ACTIVE'),
      etf: [suspendedEtfSignal()],
    });
    expect(score).toBe(12);
    expect(groupTotals.institutional_demand).toBe(0);
    expect(band?.code).toBe('VERY_FAVORABLE');
  });

  it('should not renormalise: the same 10 points read Constructive, as on the 14-point scale', () => {
    const base = others('ACTIVE');
    base.rel = base.rel
      .map((s) => ({ ...s, state: 'INACTIVE' }))
      .slice(0, 2)
      .concat(base.rel[2]);
    const { score, band } = scoreSignals({ ...base, etf: [suspendedEtfSignal()] });
    expect(score).toBe(10);
    expect(band?.code).toBe('CONSTRUCTIVE');
  });
});

describe('ETF-01 suspension — the data-status panel and confidence', () => {
  const computedAt = '2026-10-19T15:00:00Z';
  function computed(etf: object) {
    return {
      computed_at: computedAt,
      signals: [
        { id: 'BTC-01', anchor: '2026-09-01' },
        { id: 'MAC-01', anchor: '2026-10-16' },
        { id: 'MAC-02', anchor: '2026-10-16' },
        { id: 'MAC-03', anchor: '2026-09-01' },
        { id: 'REL-01', anchor: '2026-10-16' },
        { id: 'REL-03', anchor: '2026-10-16' },
        etf,
      ],
    };
  }
  const suspended = suspendedEtfSignal();
  const etfRow = (ds: { sources: { source: string }[] }) =>
    ds.sources.find((x) => x.source === ETF_FLOW_SOURCE_ID) as DataStatus['sources'][number];

  it('should report the ETF row UNAVAILABLE, say why, and date nothing', () => {
    const row = etfRow(deriveDataStatus(computed(suspended)));
    expect(row).toMatchObject({ status: 'UNAVAILABLE', reference_week_end: null });
    expect(row.stale_after).toBeNull();
    expect(row.message).toContain('is paused');
  });

  it('should cap the headline at MODERATE when the pause is the only issue, at both times', () => {
    const ds = deriveDataStatus(computed(suspended)) as unknown as DataStatus;
    expect(ds.unavailable_sources).toHaveLength(1);
    expect(ds.overall_confidence).toBe('MODERATE');
    const read = applyReadTimeFreshness(ds, new Date(computedAt));
    expect(read.overall_confidence).toBe('MODERATE');
    expect(etfRow(read).status).toBe('UNAVAILABLE');
  });

  it('should still reach LOW with a second unavailable source', () => {
    const ds = deriveDataStatus(computed(suspended)) as unknown as DataStatus;
    const second: DataStatus = {
      ...ds,
      sources: ds.sources.map((x, i) => (i === 0 ? { ...x, status: 'UNAVAILABLE' } : x)),
    };
    expect(applyReadTimeFreshness(second, new Date(computedAt)).overall_confidence).toBe('LOW');
  });
});

describe('ETF-01 suspension — every locale exists and none falls back', () => {
  const signals = tpl('signal-sentences.json');
  const groups = tpl('group-summaries.json');
  const openers = tpl('weekly-openers.json');

  it.each(LOCALES)('should carry the suspended wording in %s for every surface', (locale) => {
    expect(signals['ETF-01'].UNAVAILABLE.variants.suspended[locale]).toBeTruthy();
    expect(groups.institutional_demand.suspended[locale]).toBeTruthy();
    for (const key of [
      'suspensionStart',
      'suspensionStartNoPoints',
      'pauseEnd',
      'pauseEndNoPoints',
      'readingMissing',
      'readingBack',
      'gapBandDown',
      'gapBandUp',
      'othersHeld',
      'othersUp',
      'othersDown',
    ]) {
      expect(openers[key]?.[locale], `${key} ${locale}`).toBeTruthy();
    }
  });

  it.each(LOCALES)(
    'should select the suspended sentence in %s, never the default one',
    (locale) => {
      const set = signals['ETF-01'].UNAVAILABLE;
      const chosen = selectSignalTemplate(set, 'suspended', locale, 'test');
      expect(chosen).toBe(set.variants.suspended[locale]);
      expect(chosen).not.toBe(set[locale]);
    }
  );

  it('should THROW when a declared variant is missing a locale (deliberate absence)', () => {
    const set = structuredClone(signals['ETF-01'].UNAVAILABLE);
    delete set.variants.suspended.de;
    expect(() => selectSignalTemplate(set, 'suspended', 'de', 'ETF-01 de')).toThrow(
      /refusing to fall back/
    );
    // The other locales are unaffected.
    expect(selectSignalTemplate(set, 'suspended', 'en', 'ETF-01 en')).toBeTruthy();
  });

  it('should THROW on a variant with no templates at all', () => {
    expect(() => selectSignalTemplate({ en: 'x' }, 'suspended', 'en', 'ctx')).toThrow(
      /no templates/
    );
  });

  it('should pick the suspended group summary and throw when its locale is missing', () => {
    const ctx = {
      byId: { 'ETF-01': suspendedEtfSignal() },
      groupTotals: { institutional_demand: 0 },
      groupTpl: groups,
      signalLabels: {},
    };
    for (const locale of LOCALES) {
      const text = groupSummary(ctx, 'institutional_demand', locale);
      expect(text.startsWith(groups.institutional_demand.suspended[locale].split('{')[0])).toBe(
        true
      );
    }
    const broken = { ...ctx, groupTpl: structuredClone(groups) };
    delete broken.groupTpl.institutional_demand.suspended['pt-BR'];
    expect(() => groupSummary(broken, 'institutional_demand', 'pt-BR')).toThrow(/pt-BR/);
  });
});

describe('ETF-01 suspension — the weekly opener separates data from market', () => {
  const susp = { id: 'ETF-01', values: { variant: 'suspended' }, points: 0 };
  const activeEtf = { id: 'ETF-01', state: 'ACTIVE', points: 2, values: {} };

  it('should announce the suspension and the removed points, then what the others did', () => {
    const parts = planWeeklyOpener({
      prior: { score: 12, regime_code: 'VERY_FAVORABLE' },
      score: 10,
      regimeCode: 'CONSTRUCTIVE',
      currentEtf: susp,
      priorEtf: activeEtf,
    });
    // No band sentence: the monthly read that follows already names the band.
    expect(parts.map((p) => p.key)).toEqual(['suspensionStart', 'othersHeld']);
    expect(parts[0].slots).toEqual({ points: 2 });
  });

  it('should attribute a genuine move of the other signals to them, not to the suspension', () => {
    const up = planWeeklyOpener({
      prior: { score: 12, regime_code: 'VERY_FAVORABLE' },
      score: 11,
      regimeCode: 'CONSTRUCTIVE',
      currentEtf: susp,
      priorEtf: activeEtf,
    });
    expect(up.map((p) => p.key)).toEqual(['suspensionStart', 'othersUp']);
    expect(up[1].slots).toEqual({ score: 11, prior: 10 });
    const down = planWeeklyOpener({
      prior: { score: 12, regime_code: 'VERY_FAVORABLE' },
      score: 8,
      regimeCode: 'NEUTRAL_MIXED',
      currentEtf: susp,
      priorEtf: activeEtf,
    });
    expect(down[1]).toEqual({ key: 'othersDown', slots: { score: 8, prior: 10 } });
  });

  it('should say the suspension moved nothing when ETF-01 was adding no points', () => {
    const parts = planWeeklyOpener({
      prior: { score: 9, regime_code: 'CONSTRUCTIVE' },
      score: 9,
      regimeCode: 'CONSTRUCTIVE',
      currentEtf: susp,
      priorEtf: { id: 'ETF-01', state: 'INACTIVE', points: 0, values: {} },
    });
    expect(parts.map((p) => p.key)).toEqual(['suspensionStartNoPoints', 'othersHeld']);
  });

  it('should fall back to the ordinary opener once both sides are suspended', () => {
    const parts = planWeeklyOpener({
      prior: { score: 10, regime_code: 'CONSTRUCTIVE' },
      score: 9,
      regimeCode: 'CONSTRUCTIVE',
      currentEtf: susp,
      priorEtf: susp,
    });
    expect(parts).toEqual([{ key: 'moveDown', slots: { score: 9, prior: 10 } }]);
  });

  it.each([
    [2, 5, 3, 'pauseEnd', 'othersHeld'],
    [2, 6, 3, 'pauseEnd', 'othersUp'],
    [2, 4, 3, 'pauseEnd', 'othersDown'],
    [0, 3, 3, 'pauseEndNoPoints', 'othersHeld'],
    [0, 2, 3, 'pauseEndNoPoints', 'othersDown'],
  ])(
    'should tell a return worth %i (now %i, before %i) as ours, then what the others did',
    (points, score, prior, start, others) => {
      const parts = planWeeklyOpener({
        prior: { score: prior, regime_code: 'DEFENSIVE' },
        score,
        regimeCode: 'NEUTRAL_MIXED',
        currentEtf: { id: 'ETF-01', state: points ? 'ACTIVE' : 'INACTIVE', points, values: {} },
        priorEtf: susp,
        etfReturns: true,
      });
      expect(parts).toEqual([
        { key: start, slots: { points } },
        { key: others, slots: { score: score - points, prior } },
      ]);
    }
  );

  it.each([
    ['missing', 2, 4, 'readingMissing', 'othersHeld', 2, 2],
    ['missing', 3, 4, 'readingMissing', 'othersUp', 3, 2],
    ['missing', 1, 4, 'readingMissing', 'othersDown', 1, 2],
    ['back', 4, 2, 'readingBack', 'othersHeld', 2, 2],
    ['back', 5, 2, 'readingBack', 'othersUp', 3, 2],
    ['back', 3, 2, 'readingBack', 'othersDown', 1, 2],
  ] as const)(
    'should tell a reading that is %s (now %i, before %i) as our data, then the others',
    (change, score, prior, key, others, now, before) => {
      const parts = planWeeklyOpener({
        prior: { score: prior, regime_code: 'NEUTRAL_MIXED' },
        score,
        regimeCode: 'NEUTRAL_MIXED',
        currentEtf: undefined,
        priorEtf: undefined,
        etfGap: { change, points: 2 },
      });
      expect(parts).toEqual([
        { key, slots: { points: 2 } },
        { key: others, slots: { score: now, prior: before } },
      ]);
    }
  );

  it.each([
    ['missing', 'NEUTRAL_MIXED', 6, 'DEFENSIVE', 4, true],
    ['back', 'DEFENSIVE', 4, 'NEUTRAL_MIXED', 6, true],
    // The others moved too, and would have changed the level without the gap.
    ['missing', 'NEUTRAL_MIXED', 6, 'HOSTILE', 1, false],
    ['back', 'DEFENSIVE', 4, 'CONSTRUCTIVE', 9, false],
    ['missing', 'DEFENSIVE', 5, 'DEFENSIVE', 3, false],
  ] as const)(
    'should say the data alone changed the level only when it did (%s, %s %i to %s %i: %s)',
    (change, was, prior, regimeCode, score, said) => {
      const keys = planWeeklyOpener({
        prior: { score: prior, regime_code: was },
        score,
        regimeCode,
        etfGap: { change, points: 2 },
      } as never).map((p) => p.key);
      const band = change === 'back' ? 'gapBandUp' : 'gapBandDown';
      expect(keys.slice(2)).toEqual(said ? [band] : []);
    }
  );

  it('should produce nothing when there is no prior snapshot', () => {
    expect(
      planWeeklyOpener({
        prior: null,
        score: 10,
        regimeCode: 'CONSTRUCTIVE',
        currentEtf: susp,
        priorEtf: activeEtf,
      })
    ).toEqual([]);
  });
});

describe('ETF-01 suspension — coverage record', () => {
  const line = (runAt: string, etf: object) =>
    JSON.stringify({ run_at: runAt, signals: [{ id: 'MAC-01', state: 'ACTIVE' }, etf] });
  const susp = { id: 'ETF-01', state: 'UNAVAILABLE', values: { variant: 'suspended' } };
  const active = { id: 'ETF-01', state: 'ACTIVE', values: {} };

  it('should be empty when ETF-01 is not suspended', () => {
    expect(cycleCoverage([active], '', '2026-10-19T15:00:00Z')).toEqual({
      suspended: [],
      past_pauses: [],
    });
  });

  it('should report a gap only when points left with a reading, or came back as before it', () => {
    const at = (state: string, points: number, variant?: string) => ({
      id: 'ETF-01',
      state,
      points,
      weight: 2,
      values: variant ? { variant } : {},
    });
    const [on, off] = [at('ACTIVE', 2), at('INACTIVE', 0)];
    const unread = at('UNAVAILABLE', 0, 'unread');
    const paused = at('UNAVAILABLE', 0, 'suspended');
    const days = ['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24'];
    const gap = (...weeks: object[]) => {
      const run = weeks.length - 1;
      const archive = weeks.slice(0, run).map((w, i) => line(`${days[i]}T03:00:00Z`, w));
      return cycleCoverage([weeks[run]], archive.join('\n'), `${days[run]}T03:00:00Z`).reading_gap;
    };
    const missing = { signal_id: 'ETF-01', change: 'missing', points: 2 };
    const back = { signal_id: 'ETF-01', change: 'back', points: 2 };
    expect(gap(on, unread)).toEqual(missing);
    expect(gap(on, unread, on)).toEqual(back);
    expect(gap(on, unread, unread, on)).toEqual(back);
    // The gap goes on, moved no points, or the points may be the market's: told as usual.
    for (const weeks of [
      [on, unread, unread],
      [off, unread],
      [off, unread, on],
      [on, unread, off],
      [on, on],
      [off, on],
      [on, paused],
      [on, paused, unread],
      [on, paused, unread, on],
    ])
      expect(gap(...weeks), JSON.stringify(weeks)).toBeUndefined();
  });

  it('should measure the gap from the week the chart compares with, not from an unpublished run', () => {
    const at = (state: string, points: number) => ({ id: 'ETF-01', state, points, values: {} });
    const [on, off, unread] = [at('ACTIVE', 2), at('INACTIVE', 0), at('UNAVAILABLE', 0)];
    const gap = (published: object, archiveOnly: object, now: object, priorDay = '2026-11-03') =>
      cycleCoverage(
        [now],
        [line('2026-11-03T03:00:00Z', published), line('2026-11-05T03:00:00Z', archiveOnly)].join(
          '\n'
        ),
        '2026-11-10T03:00:00Z',
        [],
        priorDay
      ).reading_gap;
    expect(gap(on, unread, on)).toBeUndefined();
    expect(gap(off, on, unread)).toBeUndefined();
    expect(gap(on, off, unread)).toMatchObject({ change: 'missing', points: 2 });
    expect(gap(on, on, unread, '2026-11-04'), 'no archived run that day').toBeUndefined();
  });

  it('should date the suspension to the first archived run day that applied it', () => {
    const archive = [
      line('2026-10-12T15:00:00Z', active),
      line('2026-10-19T15:00:00Z', susp),
      line('2026-10-26T15:00:00Z', susp),
    ].join('\n');
    const cov = cycleCoverage([{ ...susp, weight: 2 }], archive, '2026-10-26T15:00:00Z');
    expect(cov).toEqual({
      suspended: [{ signal_id: 'ETF-01', points: 2, since: '2026-10-19' }],
      past_pauses: [],
    });
  });

  it('should count the current run even when its archive line was skipped', () => {
    const archive = line('2026-10-12T15:00:00Z', active);
    const cov = cycleCoverage([{ ...susp, weight: 2 }], archive, '2026-10-20T09:00:00Z');
    expect(cov.suspended[0].since).toBe('2026-10-20');
  });

  const inactive = { id: 'ETF-01', state: 'INACTIVE', values: {} };
  const noReading = { id: 'ETF-01', state: 'UNAVAILABLE', values: { variant: 'unread' } };
  const pausedRuns = [
    line('2026-10-12T15:00:00Z', active),
    line('2026-10-19T15:00:00Z', susp),
    line('2026-12-16T15:00:00Z', susp),
  ].join('\n');
  const first = { signal_id: 'ETF-01', since: '2026-10-19', until: '2026-12-16' };

  it('should name the return on the first run with a reading, and keep the pause after it', () => {
    const cov = cycleCoverage([inactive], pausedRuns, '2026-12-22T09:00:00Z');
    expect(cov).toEqual({
      suspended: [],
      past_pauses: [{ ...first, returned_on: '2026-12-22' }],
    });
    const later = `${pausedRuns}\n${line('2026-12-22T09:00:00Z', inactive)}`;
    expect(cycleCoverage([active], later, '2026-12-29T09:00:00Z').past_pauses).toEqual([
      { ...first, returned_on: '2026-12-22' },
    ]);
  });

  it('should follow the LAST run of a day, so a correction replaces what the day said', () => {
    const corrected = [
      pausedRuns,
      line('2026-12-22T09:00:00Z', susp),
      line('2026-12-22T09:00:00Z', inactive),
    ].join('\n');
    expect(cycleCoverage([inactive], corrected, '2026-12-29T09:00:00Z').past_pauses).toEqual([
      { ...first, returned_on: '2026-12-22' },
    ]);
  });

  it('should announce no return on a run without a reading: the gap goes on', () => {
    const cov = cycleCoverage([noReading], pausedRuns, '2026-12-22T09:00:00Z');
    expect(cov.past_pauses).toEqual([
      { signal_id: 'ETF-01', since: '2026-10-19', until: '2026-12-22', returned_on: null },
    ]);
  });

  it('should date a new pause to itself, never to the earlier one', () => {
    const later = `${pausedRuns}\n${line('2026-12-22T09:00:00Z', inactive)}`;
    const cov = cycleCoverage([{ ...susp, weight: 2 }], later, '2027-01-05T09:00:00Z');
    expect(cov.suspended[0].since).toBe('2027-01-05');
    expect(cov.past_pauses).toEqual([{ ...first, returned_on: '2026-12-22' }]);
  });

  it('should name the runs without a reading the chart shows, and whether they can move the score', () => {
    const none = (reason?: string) => ({
      id: 'ETF-01',
      state: 'UNAVAILABLE',
      points: 0,
      values: { variant: 'unread', ...(reason && { reason }) },
    });
    const days = ['2027-02-02', '2027-02-09', '2027-02-16', '2027-02-23', '2027-03-02'];
    const unread = (weeks: object[], chartDays = days.slice(0, weeks.length)) =>
      cycleCoverage(
        weeks.slice(-1),
        weeks
          .map((s, i) => JSON.stringify({ run_at: `${days[i]}T03:00:00Z`, signals: [s] }))
          .join('\n'),
        `${days[weeks.length - 1]}T03:00:00Z`,
        chartDays
      ).unread_weeks;
    const gap = (day: string, moves_score: boolean) => ({ signal_id: 'ETF-01', day, moves_score });
    const on = { ...active, points: 2 };
    const off = { ...inactive, points: 0 };
    // No gap, no field; a gap between two zeros cannot move the score.
    expect(unread([on, off])).toBeUndefined();
    expect(unread([off, none('no-summary'), off])).toEqual([gap(days[1], false)]);
    // Worth points before, after, or on the far side of a longer gap.
    expect(unread([on, none('no-summary')])).toEqual([gap(days[1], true)]);
    expect(unread([off, none('ledger-damaged'), on])).toEqual([gap(days[1], true)]);
    expect(unread([on, none('no-summary'), none('no-summary'), off])).toEqual([
      gap(days[1], true),
      gap(days[2], true),
    ]);
    // The warm-up months carry no reason: no gap. A day the chart does not show is not named.
    expect(unread([none(), on])).toBeUndefined();
    expect(unread([on, none('no-summary'), on], [days[0], days[2]])).toBeUndefined();
    // A run inside a pause, before a reading came back, is told by the pause's own note.
    expect(unread([on, susp, none('no-summary'), on])).toBeUndefined();
    expect(unread([on, susp, none('no-summary')])).toBeUndefined();
    expect(unread([on, susp, none('no-summary'), susp])).toBeUndefined();
    // After a pause whose reading came back, a new gap is its own.
    expect(unread([susp, off, none('no-summary'), susp])).toEqual([gap(days[2], false)]);
  });

  it('should drop a pause that ended before the chart begins', () => {
    const cov = cycleCoverage([active], pausedRuns, '2026-12-22T09:00:00Z', ['2026-12-20']);
    expect(cov.past_pauses).toEqual([]);
  });
});

/**
 * The two cases the #712 audit raised (2026-10-18). The suspension can coincide
 * with real moves in the other signals, so neither the start-cycle opener nor the
 * persistent chart note may attribute the whole change to the suspension, and an
 * unchanged TOTAL of the other signals must never be described as every signal
 * holding. Scores come from the real scorer; texts are the real templates.
 */
describe('ETF-01 suspension — reader text in the two audited scenarios', () => {
  const openers = tpl('weekly-openers.json');
  const I18N = join(__dirname, '../../../../../../packages/i18n/translations');
  const market = (l: string) =>
    JSON.parse(readFileSync(join(I18N, l, 'market.json'), 'utf8')).dashboard;
  const render = (parts: { key: string; slots: Record<string, number> }[], locale: string) =>
    parts
      .map(({ key, slots }) =>
        Object.entries({ ...slots, max: 14 }).reduce(
          (t: string, [k, v]) => t.replaceAll(`{${k}}`, String(v)),
          openers[key][locale] as string
        )
      )
      .join(' ');

  /** Old claims, per locale. Their return is the regression these tests exist for. */
  const ALL_ATTRIBUTED_TO_DATA: Record<string, RegExp> = {
    en: /(?:reflects|is a change in) our data, not (?:in )?the market/i,
    'pt-BR': /(?:reflete|mudança nos) nossos dados, não (?:n?o) mercado/i,
    es: /(?:refleja|cambio en) nuestros datos, no (?:en )?el mercado/i,
    de: /unsere(?:n)? Daten(?: wider)?, nicht (?:den|im) Markt/i,
  };
  const EVERY_SIGNAL_HELD: Record<string, RegExp> = {
    en: /other (?:signals|measures) (?:held|are unchanged|did not change|stayed)/i,
    'pt-BR': /(?:demais sinais|outros medidores) (?:se mantiveram|não mudaram|ficaram iguais)/i,
    es: /demás (?:señales|indicadores) (?:se mantuvieron|no cambiaron|siguen igual)/i,
    de: /übrigen (?:Signale|Kennzahlen) (?:blieben|sind) unverändert/i,
  };
  const COMBINED: Record<string, RegExp> = {
    en: /counting only the other measures, the score is unchanged/i,
    'pt-BR': /contando só os outros medidores, a nota ficou igual/i,
    es: /contando solo los demás indicadores, la puntuación no cambió/i,
    de: /nur die übrigen Kennzahlen gezählt, ist der Wert unverändert/i,
  };

  type Sig = { id: string; state: string; weight: number; values?: object };
  const W: Record<string, number> = {
    'BTC-01': 2,
    'BTC-02': 2,
    'BTC-03': 1,
    'BTC-04': 1,
    'MAC-01': 1,
    'MAC-02': 1,
    'MAC-03': 1,
    'REL-01': 1,
    'REL-02': 1,
    'REL-03': 1,
  };
  const board = (states: Record<string, string>, etf: Sig) => {
    const s = (id: string): Sig => ({ id, state: states[id], weight: W[id] });
    const pick = (p: string) =>
      Object.keys(W)
        .filter((id) => id.startsWith(p))
        .map(s);
    return scoreSignals({ btc: pick('BTC-'), macro: pick('MAC-'), rel: pick('REL-'), etf: [etf] });
  };
  const activeEtf: Sig = { id: 'ETF-01', state: 'ACTIVE', weight: 2, values: {} };
  const suspended = suspendedEtfSignal();
  // 12/14 before: everything ACTIVE except MAC-01 and MAC-02, ETF-01 ACTIVE.
  const before: Record<string, string> = {
    'BTC-01': 'ACTIVE',
    'BTC-02': 'ACTIVE',
    'BTC-03': 'ACTIVE',
    'BTC-04': 'ACTIVE',
    'MAC-01': 'INACTIVE',
    'MAC-02': 'INACTIVE',
    'MAC-03': 'ACTIVE',
    'REL-01': 'ACTIVE',
    'REL-02': 'ACTIVE',
    'REL-03': 'ACTIVE',
  };
  const prior = board(before, activeEtf);
  const coverage = { suspended: [{ signal_id: 'ETF-01', points: 2, since: '2026-10-19' }] };

  it('should start both scenarios from 12/14 with ETF-01 contributing 2', () => {
    expect(prior.score).toBe(12);
    expect(prior.groupTotals.institutional_demand).toBe(2);
  });

  describe('scenario 1 — the suspension removes 2 and another signal loses 2 (12 → 8)', () => {
    const now = board({ ...before, 'BTC-01': 'INACTIVE' }, suspended);
    const parts = planWeeklyOpener({
      prior: { score: prior.score, regime_code: prior.band?.code },
      score: now.score,
      regimeCode: now.band?.code ?? '',
      currentEtf: suspended,
      priorEtf: { ...activeEtf, points: 2 },
    });

    it('should score 8/14 and split the change into 2 (data) + 2 (the other signals)', () => {
      expect(now.score).toBe(8);
      expect(parts).toEqual([
        { key: 'suspensionStart', slots: { points: 2 } },
        { key: 'othersDown', slots: { score: 8, prior: 10 } },
      ]);
    });

    it.each(LOCALES)(
      'should, in %s, name both effects and never attribute the whole drop to the data',
      (locale) => {
        const opener = render(parts, locale);
        expect(opener).toContain('2'); // the points the suspension removed
        expect(opener).toContain('10'); // the comparable prior without them
        expect(opener).toContain('8'); // where the other signals took the score
        expect(opener).not.toMatch(EVERY_SIGNAL_HELD[locale]);
        // Control: the pattern knows the wording in use. The opener says it of the two points only.
        expect(opener).toMatch(ALL_ATTRIBUTED_TO_DATA[locale]);
        const d = market(locale);
        const { chart } = coverageNotes(coverage, 14, locale, {
          score: d.coverageNote,
          chart: d.chartCoverageNote,
          pause: d.chartPauseNote,
          gap: d.chartGapNote,
          gapMoves: d.chartGapMovesNote,
        });
        expect(chart).not.toMatch(ALL_ATTRIBUTED_TO_DATA[locale]);
        expect(chart).not.toMatch(/\{\w+\}/);
      }
    );
  });

  it('should not announce again a pause that a week without data did not end', () => {
    const now = board(before, suspended);
    const plan = (etfPauseStarts: boolean) =>
      planWeeklyOpener({
        prior: { score: now.score, regime_code: now.band?.code },
        score: now.score,
        regimeCode: now.band?.code ?? '',
        currentEtf: suspended,
        priorEtf: { id: 'ETF-01', state: 'UNAVAILABLE', points: 0, values: { variant: 'unread' } },
        etfPauseStarts,
      }).map((p) => p.key);
    expect(plan(false)).toEqual(['held']);
    expect(plan(true)[0]).toBe('suspensionStartNoPoints');
  });

  describe('scenario 2 — MAC-01 gains 1 and REL-01 loses 1 with ETF-01 suspended (total 10)', () => {
    const now = board({ ...before, 'MAC-01': 'ACTIVE', 'REL-01': 'INACTIVE' }, suspended);
    const parts = planWeeklyOpener({
      prior: { score: prior.score, regime_code: prior.band?.code },
      score: now.score,
      regimeCode: now.band?.code ?? '',
      currentEtf: suspended,
      priorEtf: { ...activeEtf, points: 2 },
    });

    it('should score 10/14 with the other signals’ combined score unchanged', () => {
      expect(now.score).toBe(10);
      expect(parts.map((p) => p.key)).toEqual(['suspensionStart', 'othersHeld']);
    });

    it.each(LOCALES)(
      'should, in %s, say the COMBINED score is unchanged, never that the signals held',
      (locale) => {
        const opener = render(parts, locale);
        expect(opener).toMatch(COMBINED[locale]);
        expect(opener).not.toMatch(EVERY_SIGNAL_HELD[locale]);
      }
    );
  });
});
