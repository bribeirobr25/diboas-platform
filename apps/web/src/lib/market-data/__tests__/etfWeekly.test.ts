/**
 * ETF-WEEKLY-1: ETF-01 from the store's weekly summary (plan MP-12, lib/etf-weekly.mjs).
 *
 *   1. Only named, aggregate fields reach this repository; anything else stops the copy.
 *   2. The four totals decide. A summary whose state disagrees with them is refused.
 *   3. Only the week the run is due counts, and no reading carries no date.
 *   4. Every reason for no reading has its wording and its effect; an unknown one stops the run.
 *   5. A correction re-scores ETF-01 on the published run and nothing else.
 *
 * Rules only: every summary here is synthetic, no committed data is read.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertEtfWeekly,
  evaluateEtf01Weekly,
  expectedReference,
  NO_READING,
  toEtfWeekly,
  weekFlows,
} from '../../../../scripts/market-refresh/lib/etf-weekly.mjs';
import { correctEtf } from '../../../../scripts/market-refresh/lib/etf-correction.mjs';
import { deriveDataStatus } from '../../../../scripts/market-refresh/lib/data-status.mjs';
import { selectSignalTemplate } from '../../../../scripts/market-refresh/lib/template-select.mjs';
import {
  signalSlots,
  renderTemplate,
} from '../../../../scripts/market-refresh/lib/signal-slots.mjs';
import { groupSummary } from '../../../../scripts/market-refresh/lib/group-summaries.mjs';
import { etfNote } from '../../../../scripts/market-refresh/etf-note.mjs';
import { publishEtfWeekly } from '../../../../scripts/market-data/publish-etf-weekly.mjs';

const SHA = 'b'.repeat(40);
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const M = 1_000_000;
const RUN = new Date('2026-11-10T08:00:00Z'); // a Tuesday; the week to 11-06 is due
const FRIDAYS = ['2026-10-16', '2026-10-23', '2026-10-30', '2026-11-06'];

const DAYS = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];
/** Five days that add up to `total`, one of them against its direction. */
const daily = (total: number) =>
  DAYS.map((session, i) => ({ session, net_usd: i === 0 ? -M : i === 4 ? total + M : 0 }));

/** A store summary, written out by hand. */
function summary(nets: number[] | null, decision: Record<string, unknown> = {}) {
  const positives = nets?.filter((n) => n > 0).length ?? null;
  return {
    schema: 1,
    reference_week_end: '2026-11-06',
    cutoff: '2026-11-10T05:00:00.000Z',
    computed_at: '2026-11-10T05:01:00.000Z',
    universe_version: '2026-01-01.1',
    decision: {
      state: positives === null ? 'UNAVAILABLE' : positives >= 3 ? 'ACTIVE' : 'INACTIVE',
      reason: null,
      selected: 'cryptoetf',
      cross_check: 'unavailable',
      hold_for_review: false,
      positives,
      ...decision,
    },
    weeks: nets && nets.map((net_usd, i) => ({ friday: FRIDAYS[i], sessions: 5, net_usd })),
    last_week_daily: nets && daily(nets[3]),
  };
}
const record = (nets: number[] | null, decision = {}) => toEtfWeekly(summary(nets, decision), SHA);
const noReading = (reason: string, hold = false) => record(null, { reason, hold_for_review: hold });
type Rec = ReturnType<typeof record>;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe('the allow-list: aggregates only, each of its type', () => {
  it('should carry exactly the named fields of a real-shaped summary', () => {
    const r = record([M, -M, 0, 2 * M]);
    expect(Object.keys(r)).toEqual([
      '_comment',
      'schema',
      'reference_week_end',
      'cutoff',
      'computed_at',
      'provider',
      'state',
      'reason',
      'positives',
      'cross_check',
      'hold_for_review',
      'weeks',
      'last_week_daily',
      'universe_version',
      'store_commit',
    ]);
    expect(Object.keys(r.weeks[0])).toEqual(['friday', 'sessions', 'net_usd']);
    expect(Object.keys(r.last_week_daily[0])).toEqual(['session', 'net_usd']);
  });

  it('should drop what the summary holds besides, and refuse it in the file itself', () => {
    const s = summary([M, M, M, M]);
    Object.assign(s, { ledger_commit: 'x', not_stable: { AAA: 1 } });
    Object.assign(s.weeks![0], { funds: { AAA: 1 } });
    Object.assign(s.last_week_daily![0], { funds: { AAA: 1 } });
    const r = toEtfWeekly(s, SHA);
    expect(JSON.stringify(r)).not.toContain('AAA');
    expect(() => assertEtfWeekly({ ...r, funds: { AAA: 1 } })).toThrow(/allow-list: funds/);
    const week = { ...r.weeks[0], AAA: 1 };
    expect(() => assertEtfWeekly({ ...r, weeks: [week, ...r.weeks.slice(1)] })).toThrow(
      /allow-list: AAA/
    );
    const day = { ...r.last_week_daily[0], AAA: 1 };
    expect(() =>
      assertEtfWeekly({ ...r, last_week_daily: [day, ...r.last_week_daily.slice(1)] })
    ).toThrow(/allow-list: AAA/);
  });

  it.each([
    ['a missing field', (r: Rec) => ({ ...r, cutoff: undefined })],
    [
      'a summary computed before its cutoff',
      (r: Rec) => ({ ...r, computed_at: '2026-11-10T04:00:00Z' }),
    ],
    ['a figure as text', (r: Rec) => ({ ...r, positives: '3' })],
    ['a net that is not a whole number', (r: Rec) => withNet(r, 0.5)],
    ['a net that is not a number', (r: Rec) => withNet(r, null)],
    ['an unknown provider', (r: Rec) => ({ ...r, provider: 'someone' })],
    ['an unknown state', (r: Rec) => ({ ...r, state: 'STRONG' })],
    ['the schema before the days', (r: Rec) => ({ ...r, schema: 1 })],
    ['a schema to come', (r: Rec) => ({ ...r, schema: 3 })],
    ['a Friday that is not one', (r: Rec) => ({ ...r, reference_week_end: '2026-11-05' })],
    ['a cutoff on another day', (r: Rec) => ({ ...r, cutoff: '2026-11-11T05:00:00.000Z' })],
    ['a short window', (r: Rec) => ({ ...r, weeks: r.weeks.slice(1) })],
    ['a skipped week', (r: Rec) => withFriday(r, '2026-10-09')],
    ['a state its totals do not give', (r: Rec) => ({ ...r, state: 'INACTIVE' })],
    ['a count its totals do not give', (r: Rec) => ({ ...r, positives: 3 })],
    ['a reason beside a reading', (r: Rec) => ({ ...r, reason: 'ledger-damaged' })],
    ['a reading from no provider', (r: Rec) => ({ ...r, provider: null })],
    ['no reading without a reason', () => ({ ...noReading('ledger-damaged'), reason: null })],
    ['a reading without its days', (r: Rec) => ({ ...r, last_week_daily: null })],
    ['a missing day', (r: Rec) => withDays(r, (d) => d.slice(1))],
    ['days out of order', (r: Rec) => withDays(r, (d) => [...d].reverse())],
    [
      'a day of another week',
      (r: Rec) => withDays(r, (d) => [{ ...d[0], session: '2026-10-30' }, ...d.slice(1)]),
    ],
    [
      'a day that is not a whole number',
      (r: Rec) =>
        withDays(r, (d) =>
          d.map((x, i) => ({ ...x, net_usd: x.net_usd + [0.5, -0.5, 0, 0, 0][i] }))
        ),
    ],
    [
      'days that do not add up to the week',
      (r: Rec) => withDays(r, (d) => [{ ...d[0], net_usd: 5 }, ...d.slice(1)]),
    ],
    [
      'days beside no reading',
      (r: Rec) => ({ ...noReading('ledger-damaged'), last_week_daily: r.last_week_daily }),
    ],
    ['weeks beside no reading', (r: Rec) => ({ ...noReading('ledger-damaged'), weeks: r.weeks })],
  ])('should refuse %s', (_name, spoil) => {
    expect(() => assertEtfWeekly(spoil(record([M, M, M, M])))).toThrow(/etf01-weekly/);
  });

  const withNet = (r: Rec, net_usd: unknown) => ({
    ...r,
    weeks: [{ ...r.weeks[0], net_usd }, ...r.weeks.slice(1)],
  });
  type Days = ReturnType<typeof daily>;
  const withDays = (r: Rec, change: (d: Days) => Days) => ({
    ...r,
    last_week_daily: change(r.last_week_daily),
  });
  const withFriday = (r: Rec, friday: string) => ({
    ...r,
    weeks: [{ ...r.weeks[0], friday }, ...r.weeks.slice(1)],
  });
});

describe('the days, on a short week and over New Year', () => {
  // Fixed weeks: the simulated one depends on the date it runs (plan MP-12 part B, section 3.6).
  it.each([
    ['2026-12-25', ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']],
    ['2027-01-01', ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']],
  ])('should want exactly the trading days of the week to %s', (friday, sessions) => {
    const back = (n: number) =>
      new Date(Date.parse(friday) - n * 7 * 86_400_000).toISOString().slice(0, 10);
    const tuesday = new Date(Date.parse(friday) + 4 * 86_400_000).toISOString();
    const week = (days: string[]) => ({
      ...summary([M, M, M, days.length * M]),
      reference_week_end: friday,
      cutoff: tuesday,
      computed_at: tuesday,
      weeks: [M, M, M, days.length * M].map((net_usd, i) => ({
        friday: back(3 - i),
        sessions: 4,
        net_usd,
      })),
      last_week_daily: days.map((session) => ({ session, net_usd: M })),
    });
    expect(toEtfWeekly(week(sessions), SHA).last_week_daily).toHaveLength(4);
    expect(() => toEtfWeekly(week([...sessions, friday]), SHA)).toThrow(/the days are/);
  });
});

describe('the bars: this very reading, or nothing', () => {
  const r = record([M, M, M, -3 * M]);
  const signal = evaluateEtf01Weekly(r, RUN);
  const bars = (sig: object, file: object | null) => weekFlows(sig, () => file);

  it.each([
    ['worth points', [M, M, M, -3 * M], 'ACTIVE'],
    ['worth none', [M, -M, -M, -3 * M], 'INACTIVE'],
  ])('should hand over the week, its provider, its total and its days: %s', (_n, nets, state) => {
    const file = record(nets);
    const sig = evaluateEtf01Weekly(file, RUN);
    expect(sig.state).toBe(state);
    expect(bars(sig, file)).toEqual({
      week_end: '2026-11-06',
      provider: 'cryptoetf',
      net_usd: -3 * M,
      days: daily(-3 * M),
    });
  });

  it('should hand over nothing without a reading, and not even open the file', () => {
    const closed = () => {
      throw new Error('read');
    };
    expect(weekFlows(evaluateEtf01Weekly(noReading('ledger-damaged'), RUN), closed)).toBeNull();
    expect(weekFlows(evaluateEtf01Weekly(null, RUN), closed)).toBeNull();
  });

  it('should stop when the file is not the one behind the reading', () => {
    for (const file of [null, record([M, M, M, 2 * M]), noReading('ledger-damaged')])
      expect(() => bars(signal, file)).toThrow(/not the published reading/);
    expect(() => bars({ ...signal, anchor: '2026-10-30' }, r)).toThrow(/not the published reading/);
  });
});

describe('the reading', () => {
  it.each([
    [[1, 1, 1, 1], 4, 'ACTIVE', undefined],
    [[1, 1, 1, -9], 3, 'ACTIVE', undefined],
    [[1, 1, 0, -9], 2, 'INACTIVE', undefined],
    [[1, 0, 0, 0], 1, 'INACTIVE', undefined],
    [[0, 0, -1, -1], 0, 'INACTIVE', 'none'],
  ])('should score %j as %i positive weeks: %s', (nets, positives, state, variant) => {
    const sig = evaluateEtf01Weekly(record(nets.map((n) => n * M)), RUN);
    expect(sig).toMatchObject({ state, weight: 2, anchor: '2026-11-06', anchorKind: 'weekly' });
    expect(sig.values).toHaveProperty('positives', positives);
    expect(sig.values.variant).toBe(variant);
  });

  it('should never count a Friday on its own day: a manual run during a Friday reads the week before last (5.640)', () => {
    // 2026-11-13 is a Friday. During it, neither it nor the Friday before has its Tuesday yet, so
    // the due week stays 2026-10-30 until Tuesday 2026-11-10, then 2026-11-06 all through Friday
    // 2026-11-13 and its last millisecond: no run stamps a week ahead of the weekly signals' Friday.
    for (const at of ['2026-11-13T00:00:00Z', '2026-11-13T15:00:00Z', '2026-11-13T23:59:59.999Z'])
      expect(expectedReference(Date.parse(at))).toBe('2026-11-06');
    expect(expectedReference(Date.parse('2026-11-14T00:00:00Z'))).toBe('2026-11-06');
    expect(expectedReference(Date.parse('2026-11-17T00:00:00Z'))).toBe('2026-11-13');
  });

  it('should count only the week that is due, from the Tuesday after its Friday', () => {
    expect(expectedReference(Date.parse('2026-11-09T23:59:59.999Z'))).toBe('2026-10-30');
    expect(expectedReference(Date.parse('2026-11-10T00:00:00Z'))).toBe('2026-11-06');
    expect(expectedReference(Date.parse('2026-11-16T23:59:59Z'))).toBe('2026-11-06');
    const r = record([M, M, M, M]);
    expect(evaluateEtf01Weekly(r, new Date('2026-11-16T12:00:00Z')).state).toBe('ACTIVE');
    for (const at of ['2026-11-17T02:07:00Z', '2026-11-09T12:00:00Z', '2026-11-10T04:59:59Z']) {
      const sig = evaluateEtf01Weekly(r, new Date(at));
      expect(sig, at).toMatchObject({ state: 'UNAVAILABLE', anchor: null });
      expect(sig.values, at).toMatchObject({ reason: 'no-summary', cutoff: null });
    }
    expect(evaluateEtf01Weekly(null, RUN).values).toHaveProperty('reason', 'no-summary');
  });

  it.each([NaN, '2026-12-04'])(
    'should refuse %s as an instant, never pick a week for it',
    (now) => {
      expect(() => expectedReference(now as number)).toThrow(TypeError);
    }
  );

  it('should never score a malformed record that skipped the loader', () => {
    expect(() => evaluateEtf01Weekly({ ...record([M, M, M, M]), positives: 2 }, RUN)).toThrow();
  });
});

describe('no reading: the wording and the confidence of every reason', () => {
  /** The approved table (plan MP-12 §3), written out apart from the code. */
  const TABLE = {
    'no-summary': ['unread', 'LOW'],
    'history-unreadable': ['unread', 'LOW'],
    'ledger-damaged': ['unread', 'LOW'],
    'invalid-observation': ['unread', 'LOW'],
    'calendar-not-covering': ['unread', null],
    'insufficient-history': ['unsettled', 'LOW'],
    'provider-disagreement': ['disagree', null],
  } as const;
  const signals = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '../../../../scripts/market-refresh/templates/signal-sentences.json'),
      'utf8'
    )
  )['ETF-01'];

  it('should cover exactly the approved reasons', () => {
    expect(Object.keys(NO_READING).sort()).toEqual(Object.keys(TABLE).sort());
  });

  it.each(Object.entries(TABLE))(
    'should word %s and set its confidence',
    (reason, [variant, low]) => {
      const week = reason === 'no-summary' ? null : noReading(reason);
      const sig = evaluateEtf01Weekly(week, RUN);
      expect(sig).toMatchObject({ state: 'UNAVAILABLE', anchor: null });
      expect(sig.values).toMatchObject({ variant, confidenceEffect: low });
      const status = deriveDataStatus({ computed_at: RUN.toISOString(), signals: OTHERS(sig) });
      const row = status.sources.at(-1)!;
      expect(row).toMatchObject({ status: 'UNAVAILABLE', confidence_effect: low });
      expect(row).toMatchObject({ reference_week_end: null, stale_after: null });
      expect(status.overall_confidence).toBe(low ?? 'MODERATE');
      for (const locale of LOCALES) {
        const text = selectSignalTemplate(signals.UNAVAILABLE, variant, locale, 'test');
        expect(text).toBe(signals.UNAVAILABLE.variants[variant][locale]);
      }
    }
  );

  it('should stop on a reason it does not know', () => {
    expect(() => noReading('something-new')).toThrow(/reason is not valid/);
    const forged = { ...noReading('ledger-damaged'), reason: 'toString' };
    expect(() => evaluateEtf01Weekly(forged, RUN)).toThrow(/reason is not valid/);
  });

  it('should ask for a review exactly when the summary does', () => {
    const note = (week: Rec | null) => etfNote({ signals: [evaluateEtf01Weekly(week, RUN)] });
    expect(note(noReading('provider-disagreement', true)).hold).toBe(true);
    expect(note(noReading('provider-disagreement', true)).note).toContain('asks for a review');
    expect(note(record([M, M, M, M], { hold_for_review: true })).hold).toBe(true);
    for (const week of [record([M, M, M, M]), noReading('insufficient-history'), null])
      expect(note(week).hold).toBe(false);
    for (const week of [record([-M, M, M, M]), null]) expect(note(week).note).not.toMatch(/\n/);
  });

  it('should keep the review of a carried week, and ask for one when the newest is refused', () => {
    const computed = {
      computed_at: '2026-11-10T08:00:00Z',
      signals: [evaluateEtf01Weekly(record([M, M, M, M]), RUN)],
    };
    const row = (run_at: string, hold: boolean) => ({
      run_at,
      signals: [{ id: 'ETF-01', values: { holdForReview: hold } }],
    });
    const carried = etfNote(computed, { addedRows: [row('2026-11-03T08:00:00Z', true)] });
    expect(carried).toMatchObject({ hold: true });
    expect(carried.note).toContain('run of 2026-11-03');
    expect(carried.note).not.toMatch(/\n/);
    // An earlier run of the same day is replaced by this one; a clean carried week holds nothing.
    for (const other of [row('2026-11-10T03:00:00Z', true), row('2026-11-03T08:00:00Z', false)])
      expect(etfNote(computed, { addedRows: [other] }).hold).toBe(false);
    expect(etfNote(computed, { refused: true })).toMatchObject({
      hold: true,
      note: expect.stringContaining('was refused'),
    });
  });

  it.each(LOCALES)('should say in %s how many weeks were positive, or that none was', (locale) => {
    for (const nets of [
      [M, M, M, M],
      [M, -M, -M, -M],
      [-M, -M, -M, -M],
    ]) {
      const sig = evaluateEtf01Weekly(record(nets), RUN);
      const text = renderTemplate(
        selectSignalTemplate(signals[sig.state], sig.values.variant, locale, 'test'),
        signalSlots(sig, locale, null),
        'test'
      );
      expect(text).not.toMatch(/\{|\b0\b/);
      const count = 'positives' in sig.values ? sig.values.positives : null;
      if (count) expect(text).toContain(String(count));
    }
  });
});

/** The other ten signals' anchors, all fresh at RUN, with the ETF signal last. */
function OTHERS(etf: { id: string }): { id: string }[] {
  const at = (id: string, anchor: string) => ({ id, anchor });
  return [
    at('BTC-01', '2026-10-01'),
    at('MAC-01', '2026-11-06'),
    at('MAC-02', '2026-11-06'),
    at('MAC-03', '2026-10-01'),
    at('REL-01', '2026-11-06'),
    at('REL-03', '2026-11-06'),
    etf,
  ];
}

describe('the panel row of a reading', () => {
  it('should date the week and the collection apart, with the deadlines of the freshness rule', () => {
    const sig = evaluateEtf01Weekly(record([M, M, M, M]), RUN);
    const status = deriveDataStatus({ computed_at: RUN.toISOString(), signals: OTHERS(sig) });
    expect(status.sources.at(-1)).toMatchObject({
      status: 'FRESH',
      reference_week_end: '2026-11-06',
      last_updated_at: '2026-11-10T05:00:00Z',
      expected_next_update_at: '2026-11-17T00:00:00Z', // R + 11
      delayed_after: '2026-11-18T00:00:00Z', // R + 12
      stale_after: '2026-11-28T00:00:00Z', // R + 22
      confidence_effect: null,
    });
    expect(status.overall_confidence).toBe('HIGH');
  });
});

describe('copying the summary from the store', () => {
  function store(files: Record<string, object>) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-weekly-'));
    dirs.push(root);
    for (const [name, content] of Object.entries(files)) {
      const file = path.join(root, 'market/etf/summary', name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(content));
    }
    const out = path.join(root, 'out.json');
    const publish = (nowMs = RUN.getTime()) =>
      publishEtfWeekly({ storeDir: path.join(root, 'market'), storeCommit: SHA, nowMs, out });
    return { out, publish, read: () => JSON.parse(fs.readFileSync(out, 'utf8')) };
  }
  const later = {
    ...summary([M, M, M, M]),
    cutoff: '2026-11-10T07:00:00.000Z',
    computed_at: '2026-11-10T07:01:00.000Z',
  };

  it('should take the newest summary that existed at the run, and only of the week due', () => {
    const s = store({
      '2026-11-06/a.json': summary([-M, -M, -M, -M]),
      '2026-11-06/b.json': later,
      '2026-10-30/c.json': { ...summary([M, M, M, M]), reference_week_end: '2026-10-30' },
    });
    expect(s.publish()).toMatchObject({ written: true, state: 'ACTIVE' });
    // At 06:00 the 07:00 one did not exist yet: a correction can never use later knowledge.
    expect(s.publish(Date.parse('2026-11-10T06:00:00Z'))).toMatchObject({ state: 'INACTIVE' });
    expect(s.read().cutoff).toBe('2026-11-10T05:00:00.000Z');
  });

  it('should not take a summary computed after the run, although its cutoff is earlier', () => {
    // The Wednesday fallback caps the cutoff at the end of Tuesday (etf-summary.mjs).
    const capped = {
      ...summary([M, M, M, M]),
      cutoff: '2026-11-10T23:59:59.999Z',
      computed_at: '2026-11-11T10:00:00.000Z',
    };
    const s = store({ '2026-11-06/a.json': capped });
    const run = Date.parse('2026-11-11T05:00:00Z');
    expect(s.publish(run)).toMatchObject({ written: false });
    const read = (at: number) => evaluateEtf01Weekly(toEtfWeekly(capped, SHA), new Date(at));
    expect(read(run).values).toMatchObject({ reason: 'no-summary' });
    expect(read(Date.parse('2026-11-11T10:00:00Z')).state).toBe('ACTIVE');
  });

  it('should write nothing when the week has no summary', () => {
    const s = store({ '2026-10-30/c.json': summary([M, M, M, M]) });
    expect(s.publish()).toEqual({ written: false, reference: '2026-11-06' });
    expect(fs.existsSync(s.out)).toBe(false);
  });

  it('should write nothing when it refuses one', () => {
    const lying = summary([M, M, M, M], { state: 'INACTIVE', positives: 1 });
    const s = store({ '2026-11-06/a.json': lying });
    expect(() => s.publish()).toThrow(/the totals give ACTIVE \(4 positive\)/);
    const misfiled = store({
      '2026-11-06/a.json': { ...later, reference_week_end: '2026-10-30' },
    });
    expect(() => misfiled.publish()).toThrow(/describes 2026-10-30/);
    expect(fs.existsSync(s.out) || fs.existsSync(misfiled.out)).toBe(false);
  });
});

describe('correcting the published run', () => {
  const other = (id: string, points: number, anchor: string | null = '2026-11-06') => ({
    id,
    state: points ? 'ACTIVE' : 'INACTIVE',
    weight: 1,
    points,
    detail: id,
    values: { close: 1 },
    anchor,
    anchorKind: 'weekly',
  });
  const published = () => ({
    computed_at: RUN.toISOString(),
    score: 2,
    regime_code: 'HOSTILE',
    group_totals: {
      btc_structure: 1,
      macro_environment: 1,
      institutional_demand: 0,
      relative_strength: 0,
    },
    anchor_spread_days: 35,
    anchor_warning: 'ETF-01 lags',
    btc_append: null,
    signals: [
      other('BTC-04', 1),
      other('MAC-03', 1),
      { ...other('ETF-01', 0, '2026-10-02'), state: 'UNAVAILABLE', weight: 2 },
      other('REL-01', 0),
    ],
  });

  it('should re-score ETF-01 alone, at the same instant, and clear its anchor warning', () => {
    const before = published();
    const after = correctEtf(before, record([M, M, M, M]));
    expect(after).toMatchObject({
      computed_at: before.computed_at,
      score: 4,
      regime_code: 'DEFENSIVE',
      anchor_spread_days: 0,
      anchor_warning: null,
    });
    const rest = (c: object) =>
      (c as { signals: { id: string }[] }).signals.filter((s) => s.id !== 'ETF-01');
    expect(rest(after)).toEqual(rest(before));
    expect(before).toEqual(published()); // the input is untouched
  });

  it('should refuse a week that gives no reading, or a summary newer than the run', () => {
    expect(() => correctEtf(published(), null)).toThrow(/no ETF reading/);
    const newer = { ...record([M, M, M, M]), computed_at: '2026-11-10T09:00:00.000Z' };
    expect(() => correctEtf(published(), newer)).toThrow(/no ETF reading/);
  });

  it('should refuse to touch a run whose other groups no longer add up', () => {
    const changed = published();
    changed.group_totals.macro_environment = 2;
    expect(() => correctEtf(changed, record([M, M, M, M]))).toThrow(/macro_environment/);
  });
});

describe('the words of the return', () => {
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, rel), 'utf8');
  const T = '../../../../scripts/market-refresh/templates/';
  const all = [
    ...['signal-sentences', 'group-summaries', 'weekly-openers'].map((f) => read(`${T}${f}.json`)),
    ...LOCALES.map((l) => read(`../../../../../../packages/i18n/translations/${l}/market.json`)),
  ].join('\n');

  it('should no longer give the old reason for a pause in any template or translation', () => {
    // `historicalLead` says "week by week" of the chart, so the old reason is matched as a clause.
    expect(all).not.toMatch(/because (we cannot|its data cannot)|porque (não conseguimos|os seus)/);
    expect(all).not.toMatch(/porque (no podemos|sus datos no)|weil (wir ihre|sich ihre) Daten/);
  });

  it('should say nothing about share counts or about checking one source against another', () => {
    expect(all).not.toMatch(
      /share[- ]count|contagem de cotas|recuento de participaciones|Anteilszahl/i
    );
    expect(all).not.toMatch(/cross-?check|verificad[oa] por dois|contrastad[oa]|gegengeprüft/i);
  });

  it('should give the group line at 0 points for a week that was measured', () => {
    const groupTpl = JSON.parse(read(`${T}group-summaries.json`));
    const etf = evaluateEtf01Weekly(record([M, -M, -M, -M]), RUN);
    for (const locale of LOCALES) {
      const text = groupSummary(
        {
          byId: { 'ETF-01': etf },
          groupTotals: { institutional_demand: 0 },
          groupTpl,
          signalLabels: JSON.parse(read(`${T}signal-labels.json`)),
        },
        'institutional_demand',
        locale
      );
      const approved = groupTpl.institutional_demand.weak[locale];
      expect(text).toBe(approved.replace('{points}', '0').replace('{max}', '2'));
    }
  });
});
