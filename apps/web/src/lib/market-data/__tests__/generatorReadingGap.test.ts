/**
 * The generator, run for real on a copy of the committed week plus one: a reading worth points
 * goes missing, then comes back (5.1150). The unit tests check the gap and the opener apart; only
 * this sees `generate.mjs` hand one to the other, on every run of the suite.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { etfWeek } from '../../market/__tests__/fixtures/experimentalAudit';
import { BANDS } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';

const ROOT = path.resolve(__dirname, '../../../../../..');
const SHARED = 'apps/web/data/market/shared';
let copy = '';
afterEach(() => fs.rmSync(copy, { recursive: true, force: true }));

type Signal = { id: string; state: string; points: number; values: object };
const bandOf = (score: number) => BANDS.find((b) => score >= b.min && score <= b.max)!.code;

/** The regime the generator writes one week on, ETF-01 going from `before` to `now`. */
function nextWeek(before: object[], now: object, publishFile = true) {
  copy = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'generator-gap-')));
  for (const dir of ['apps/web/scripts', 'apps/web/data/market', 'apps/web/src/lib/market-data'])
    fs.cpSync(path.join(ROOT, dir), path.join(copy, dir), { recursive: true });
  for (const dir of ['node_modules', 'apps/web/node_modules'])
    fs.symlinkSync(path.join(ROOT, dir), path.join(copy, dir));
  const file = (name: string) => path.join(copy, SHARED, name);
  const read = (name: string) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  const computed = read('computed.json');
  const historical = read('historical.json');
  const base = computed.score - computed.signals.find((s: Signal) => s.id === 'ETF-01').points;
  const signalsWith = (etf: object) =>
    computed.signals.map((s: Signal) => (s.id === 'ETF-01' ? { ...s, ...etf } : s));
  const scoreWith = (etf: object) => base + (etf as Signal).points;
  const day = (weeks: number) =>
    new Date(Date.parse(computed.computed_at) + weeks * 7 * 86_400_000).toISOString();
  const [row] = fs.readFileSync(file('run-archive.jsonl'), 'utf8').trim().split('\n').slice(-1);
  before.forEach((etf, i) => {
    const run_at = day(i + 1);
    fs.appendFileSync(
      file('run-archive.jsonl'),
      `${JSON.stringify({ ...JSON.parse(row), run_at, signals: signalsWith(etf) })}\n`
    );
    const score = scoreWith(etf);
    historical.snapshots.push({
      ...historical.snapshots.at(-1),
      date: run_at,
      score,
      regime_code: bandOf(score),
    });
  });
  fs.writeFileSync(file('historical.json'), JSON.stringify(historical));
  const score = scoreWith(now);
  fs.writeFileSync(
    file('computed.json'),
    JSON.stringify({
      ...computed,
      computed_at: day(before.length + 1),
      signals: signalsWith(now),
      score,
      regime_code: bandOf(score),
    })
  );
  if (publishFile) fs.writeFileSync(file('etf01-weekly.json'), JSON.stringify(WEEK));
  execFileSync('node', ['apps/web/scripts/market-refresh/generate.mjs'], {
    cwd: copy,
    stdio: 'pipe',
  });
  const signals: { groups: { signals: { id: string; week_flows?: object }[] }[] } =
    read('signals.json');
  const shown = signals.groups.flatMap((g) => g.signals).find((s) => s.id === 'ETF-01')!;
  const days = [...before, now].map((_, i) => day(i + 1).slice(0, 10));
  return { regime: read('regime.json'), base, bars: shown.week_flows, days };
}

// The public file behind the reading: its Friday and its total are the reading's own.
const WEEK = etfWeek('2026-11-06', [1, 1, 1, 7]);
const on = {
  state: 'ACTIVE',
  points: 2,
  anchor: '2026-11-06',
  values: { positives: 4, lastFlowUsd: 7 },
};
const unread = {
  state: 'UNAVAILABLE',
  points: 0,
  anchor: null,
  values: { variant: 'unread', reason: 'no-summary' },
};

describe('generate.mjs — a reading that goes missing and comes back', () => {
  it.each([
    ['missing', [on], unread, 'We have no usable figures this time'],
    ['back', [on, unread], on, 'We have usable figures again'],
  ] as const)(
    'should open with our data, not the market, when it is %s',
    (change, before, now, words) => {
      const { regime, base, bars, days } = nextWeek([...before], now);
      const unreadDay = days[[...before, now].indexOf(unread)];
      expect(regime.coverage.reading_gap).toEqual({ signal_id: 'ETF-01', change, points: 2 });
      const plain: string = regime.summary.en.plain;
      expect(plain.startsWith(words), plain).toBe(true);
      expect(plain).toContain(
        `Counting only the other measures, the score is unchanged at ${base} of 14.`
      );
      expect(plain).not.toMatch(/The score (rose|fell)/);
      // The bars are there with a reading and gone without one; the chart's note names the week.
      if (change === 'missing') expect(bars).toBeUndefined();
      else expect(bars).toMatchObject({ week_end: '2026-11-06', net_usd: 7 });
      // The planted week only: the committed history may hold unread weeks of its own.
      expect(regime.coverage.unread_weeks.at(-1)).toEqual({
        signal_id: 'ETF-01',
        day: unreadDay,
        moves_score: true,
      });
    },
    30_000
  );

  it('should have --check name bars edited by hand, even when they still add up', () => {
    nextWeek([on], on);
    const file = path.join(copy, SHARED, 'signals.json');
    const check = () =>
      spawnSync('node', ['apps/web/scripts/market-refresh/generate.mjs', '--check'], {
        cwd: copy,
        encoding: 'utf8',
      });
    expect(check().status).toBe(0);
    const signals = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { week_flows } = signals.groups
      .flatMap((g: { signals: Signal[] }) => g.signals)
      .find((s: Signal) => s.id === 'ETF-01');
    week_flows.days[0].net_usd += 1;
    week_flows.days[1].net_usd -= 1;
    fs.writeFileSync(file, JSON.stringify(signals));
    const { status, stderr } = check();
    expect([status, stderr]).toEqual([1, expect.stringContaining('signals.ETF-01.week_flows')]);
  }, 30_000);

  it('should stop, and change nothing, when the file is not the one behind the reading', () => {
    expect(() => nextWeek([on], on, false)).toThrow(/not the published reading/);
    const shown = fs.readFileSync(path.join(copy, SHARED, 'signals.json'), 'utf8');
    expect(shown).toBe(fs.readFileSync(path.join(ROOT, SHARED, 'signals.json'), 'utf8'));
  }, 30_000);
});
