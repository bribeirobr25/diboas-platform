/**
 * Experimental contract audit; intentionally outside the weekly blocking directories.
 * Script mutation experiments use MARKET_AUDIT_SCRIPTS, always a disposable copy.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { applyReadTimeFreshness } from '../../analytics-sdk/freshness';
import type { DataStatus } from '../../analytics-sdk/types';
import {
  cleanup,
  computed,
  etfWeek,
  load,
  locales,
  sandbox,
  scripts,
  sha,
} from './fixtures/experimentalAudit';

const { resolveEtfSignals } = await load('lib/market-sources.mjs');
const { deriveDataStatus } = await load('lib/data-status.mjs');
const { scoreSignals, strictFridayCloses, evaluateMacro, evaluateBtcStructure } =
  await load('lib/regime-engine.mjs');
const { writeFileAtomic } = await load('lib/atomic.mjs');
const { selectSignalTemplate } = await load('lib/template-select.mjs');
const now = new Date('2026-10-26T06:20:00Z');
type Week = ReturnType<typeof etfWeek> | null;
const signal = (week: Week, at: Date = now, active = false) =>
  resolveEtfSignals(week, at, { active })[0];
const panel = (at: string, week: Week) =>
  deriveDataStatus(computed(at, signal(week, new Date(at)))) as DataStatus;
const WEEK = etfWeek('2026-10-16');
const etfRow = (ds: DataStatus) => ds.sources.find((s) => s.source.startsWith('Store:ETF'))!;
afterAll(cleanup);

describe('A: interrupted writes', () => {
  it('A07 interrupted atomic replacement leaves the old JSON and supports retry', () => {
    const box = sandbox();
    const target = path.join(box.root, 'synthetic.json');
    fs.writeFileSync(target, '{"version":1}\n');
    const before = sha(target);
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => {
      throw new Error('synthetic rename failure');
    });
    try {
      expect(() => writeFileAtomic(target, '{"version":2}\n')).toThrow('synthetic rename failure');
      expect(sha(target)).toBe(before);
      expect(fs.readdirSync(box.root).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    } finally {
      rename.mockRestore();
    }
    writeFileAtomic(target, '{"version":2}\n');
    expect(JSON.parse(fs.readFileSync(target, 'utf8'))).toEqual({ version: 2 });
  });
});

describe('B: independent time and scoring oracles', () => {
  it('B01 exhausts 1024 states of the other ten signals: suspended ETF never scores or rescales', () => {
    const weights = [2, 2, 1, 1, 1, 1, 1, 1, 1, 1];
    for (let bits = 0; bits < 1024; bits++) {
      const rest = weights.map((weight, i) => ({
        id: `synthetic-${i}`,
        weight,
        state: bits & (1 << i) ? 'ACTIVE' : 'INACTIVE',
      }));
      const etf = signal(WEEK, now, true);
      expect(etf.state).toBe('UNAVAILABLE');
      expect(etf.values.variant).toBe('suspended');
      const result = scoreSignals({
        btc: rest.slice(0, 4),
        macro: rest.slice(4, 7),
        rel: rest.slice(7),
        etf: [etf],
      });
      const expected = weights.reduce((sum, w, i) => sum + (bits & (1 << i) ? w : 0), 0);
      expect(result.score).toBe(expected);
      expect(result.groupTotals.institutional_demand).toBe(0);
      const band =
        expected <= 2
          ? 'HOSTILE'
          : expected <= 5
            ? 'DEFENSIVE'
            : expected <= 8
              ? 'NEUTRAL_MIXED'
              : expected <= 11
                ? 'CONSTRUCTIVE'
                : 'VERY_FAVORABLE';
      expect(result.band.code).toBe(band);
    }
  });

  it.each([-1, 0, 1])('B02 ETF 22-day expiry at offset %i ms, counted from the Friday', (delta) => {
    const ds = panel('2026-10-26T06:20:00Z', WEEK);
    expect((etfRow(ds) as { reference_week_end?: string }).reference_week_end).toBe('2026-10-16');
    expect(etfRow(ds)).toMatchObject({
      status: 'FRESH',
      last_updated_at: '2026-10-20T05:00:00Z',
      stale_after: '2026-11-07T00:00:00Z',
    });
    const at = new Date(Date.parse('2026-11-07T00:00:00Z') + delta);
    expect(etfRow(applyReadTimeFreshness(ds, at)).status).toBe(delta <= 0 ? 'DELAYED' : 'STALE');
  });

  it('B02b an older week is no reading: no points, no date, LOW', () => {
    // From Tuesday 27/10 the week to 23/10 is due; the week to 16/10 no longer counts.
    const ds = panel('2026-10-27T00:00:00Z', WEEK);
    expect(signal(WEEK, new Date('2026-10-26T23:59:59Z')).state).toBe('ACTIVE');
    expect(signal(WEEK, new Date('2026-10-27T00:00:00Z')).state).toBe('UNAVAILABLE');
    expect(etfRow(ds)).toMatchObject({
      status: 'UNAVAILABLE',
      reference_week_end: null,
      last_updated_at: null,
      stale_after: null,
    });
    expect(ds.overall_confidence).toBe('LOW');
  });

  it('B03 per-source deadlines are strict (past, not at); clock-only reading never promotes a source', () => {
    // Requirement: the read-time overlay only DOWNGRADES (freshness.ts header:
    // "it never promotes a source the pipeline called DELAYED"), and a deadline
    // is passed only strictly after its instant. Starting from every status the
    // overlay can receive, the result is the worse of the input status and the
    // clock's verdict, never better.
    expect.hasAssertions();
    const rank = { FRESH: 0, DELAYED: 1, STALE: 2 } as const;
    type Graded = keyof typeof rank;
    const ds = panel('2026-10-26T06:20:00Z', WEEK);
    for (const source of ds.sources) {
      for (const key of ['delayed_after', 'stale_after'] as const) {
        const deadline = source[key];
        if (!deadline) continue;
        for (const start of ['FRESH', 'DELAYED', 'STALE'] as const) {
          const isolated = { ...ds, sources: [{ ...source, status: start }] };
          for (const delta of [-1, 0, 1]) {
            const t = new Date(Date.parse(deadline) + delta);
            const output = applyReadTimeFreshness(isolated, t).sources[0].status as Graded;
            const stale = t.getTime() > Date.parse(source.stale_after ?? '');
            const delayed = t.getTime() > Date.parse(source.delayed_after ?? '');
            const clock: Graded = stale ? 'STALE' : delayed ? 'DELAYED' : 'FRESH';
            const expected = rank[start] >= rank[clock] ? start : clock;
            expect(output).toBe(expected);
            expect(rank[output]).toBeGreaterThanOrEqual(rank[start]);
          }
        }
      }
    }
  });

  it('N02 exact monthly grace boundary must agree at generation and read time (fixed 5.630)', () => {
    const LATER = etfWeek('2026-10-30');
    const before = panel('2026-11-03T23:59:59.999Z', LATER);
    const at = new Date('2026-11-04T00:00:00Z');
    // Hold all observations fixed; only the clock moves.
    const input = computed(
      before.last_successful_update_at!,
      signal(LATER, new Date('2026-11-03T23:59:59.999Z'))
    );
    input.signals.find((s) => s.id === 'BTC-01')!.anchor = '2026-09-01';
    const old = deriveDataStatus(input) as DataStatus;
    const built = deriveDataStatus({ ...input, computed_at: at.toISOString() });
    expect(applyReadTimeFreshness(old, at).sources[0].status).toBe(built.sources[0].status);
  });

  it('N03 a run without ETF data must not invent last-updated dates from each new run', () => {
    const first = panel('2026-10-26T06:20:00Z', null);
    const later = panel('2026-12-28T06:20:00Z', null);
    // R3: with no evidence added, a new run cannot advance the evidence date.
    // Do not prescribe null representation or a new confidence policy here.
    expect(etfRow(later).last_updated_at).toBe(etfRow(first).last_updated_at);
  });

  it('B04 the host time zone never changes generation or read-time results (DST, month and year rolls)', () => {
    // Requirement: deadlines are UTC instants, so the panel built AND read on a
    // host in any time zone equals the UTC result. (The earlier version compared
    // two spellings of the same instant, which can never differ.) Node honours
    // a runtime change of process.env.TZ; it is restored afterwards.
    const instants = [
      '2026-10-29T23:59:59.999Z',
      '2026-10-30T00:00:00.000Z',
      '2026-10-30T00:00:00.001Z',
      '2026-11-01T06:00:00Z', // US DST ends
      '2026-10-25T01:00:00Z', // EU DST ends
      '2027-01-01T00:00:00Z',
    ];
    const run = () =>
      instants.map((at) =>
        applyReadTimeFreshness(panel('2026-10-26T06:20:00Z', WEEK), new Date(at))
      );
    const original = process.env.TZ;
    try {
      process.env.TZ = 'UTC';
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('UTC');
      const utc = run();
      for (const tz of [
        'Asia/Tokyo',
        'America/Los_Angeles',
        'Pacific/Kiritimati',
        'America/Sao_Paulo',
        'Europe/Berlin',
      ]) {
        process.env.TZ = tz;
        // The switch really happened (it does not in worker threads, where this would fail loudly).
        expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(tz);
        expect(run()).toEqual(utc);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});

describe('C: communication contract', () => {
  it.each(locales)('C01 missing suspension translation fails closed in %s', (locale) => {
    const templates = JSON.parse(
      fs.readFileSync(path.join(scripts, 'templates/signal-sentences.json'), 'utf8')
    );
    const set = templates['ETF-01'].UNAVAILABLE;
    expect(selectSignalTemplate(set, 'suspended', locale, 'ETF-01')).toBeTruthy();
    delete set.variants.suspended[locale];
    expect(() => selectSignalTemplate(set, 'suspended', locale, 'ETF-01')).toThrow(
      `has no ${locale} template`
    );
  });

  // K02: canonical ordinary regressions in presentationState.test.ts.
});

describe('D: bounded expansion justified by source-quality gaps', () => {
  const daily = Array.from(
    { length: 200 },
    (_, i) => [new Date(Date.UTC(2026, 2, 1 + i)), 100 + i / 100] as [Date, number]
  );
  const m2 = Array.from(
    { length: 13 },
    (_, i) => [new Date(Date.UTC(2025, 9 + i, 1)), 100 + i] as [Date, number]
  );
  it('K03 M2 with a missing mandatory month must not silently become a 12-month change (fixed 5.626)', () => {
    const missing = m2.map(([d, v]) => [new Date(d), v] as [Date, number]);
    missing[0][0] = new Date('2025-09-01T00:00:00Z'); // 13 months, still 13 rows
    expect(() =>
      evaluateMacro({ dxyDaily: daily, us10yDaily: daily, m2Monthly: missing }, now)
    ).toThrow(/INVALID SERIES \(5\.626\).*skips from 2025-09 to/);
  });
  it('K04 M2 invalid numeric value must fail closed (fixed 5.626)', () => {
    const invalid = m2.map(([d, v]) => [d, v] as [Date, number]);
    invalid[0][1] = NaN;
    expect(() =>
      evaluateMacro({ dxyDaily: daily, us10yDaily: daily, m2Monthly: invalid }, now)
    ).toThrow(/INVALID SERIES \(5\.626\).*non-finite or non-positive/);
  });
  it('K05 Friday before close is not a confirmed Friday (fixed 5.625)', () => {
    expect(
      strictFridayCloses(
        [[new Date('2026-10-23T00:00:00Z'), 123]],
        new Date('2026-10-23T01:00:00Z')
      )
    ).toEqual([]);
  });
  it('D01 missing expected BTC month is refused, independent of sufficient history depth', () => {
    const months = Array.from({ length: 60 }, (_, i) => ({
      ym: new Date(Date.UTC(2021, 8 + i, 1)).toISOString().slice(0, 10),
      close: 100 + i,
    }));
    expect(() => evaluateBtcStructure(months, now)).toThrow(/STALE INPUT/);
  });
});
