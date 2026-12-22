/**
 * The generator, run for real on a copy of the committed week plus one: a reading worth points
 * goes missing, then comes back (5.1150). The unit tests check the gap and the opener apart; only
 * this sees `generate.mjs` hand one to the other, on every run of the suite.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BANDS } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';

const ROOT = path.resolve(__dirname, '../../../../../..');
const SHARED = 'apps/web/data/market/shared';
let copy = '';
afterEach(() => fs.rmSync(copy, { recursive: true, force: true }));

type Signal = { id: string; state: string; points: number; values: object };
const bandOf = (score: number) => BANDS.find((b) => score >= b.min && score <= b.max)!.code;

/** The regime the generator writes one week on, ETF-01 going from `before` to `now`. */
function nextWeek(before: object[], now: object) {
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
  execFileSync('node', ['apps/web/scripts/market-refresh/generate.mjs'], {
    cwd: copy,
    stdio: 'pipe',
  });
  return { regime: read('regime.json'), base };
}

const on = { state: 'ACTIVE', points: 2, values: { positives: 4 } };
const unread = {
  state: 'UNAVAILABLE',
  points: 0,
  values: { variant: 'unread', reason: 'no-summary' },
};

describe('generate.mjs — a reading that goes missing and comes back', () => {
  it.each([
    ['missing', [on], unread, 'We have no usable figures this time'],
    ['back', [on, unread], on, 'We have usable figures again'],
  ] as const)(
    'should open with our data, not the market, when it is %s',
    (change, before, now, words) => {
      const { regime, base } = nextWeek([...before], now);
      expect(regime.coverage.reading_gap).toEqual({ signal_id: 'ETF-01', change, points: 2 });
      const plain: string = regime.summary.en.plain;
      expect(plain.startsWith(words), plain).toBe(true);
      expect(plain).toContain(
        `Counting only the other measures, the score is unchanged at ${base} of 14.`
      );
      expect(plain).not.toMatch(/The score (rose|fell)/);
    },
    30_000
  );
});
