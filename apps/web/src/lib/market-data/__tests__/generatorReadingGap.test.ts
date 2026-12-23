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
const MONTHLY = 'apps/web/src/lib/market-data/data/monthlyPrices.json';
let copy = '';
afterEach(() => fs.rmSync(copy, { recursive: true, force: true }));

type StateView = { story: Record<string, object> };
type Signal = { id: string; state: string; points: number; values: object };
const bandOf = (score: number) => BANDS.find((b) => score >= b.min && score <= b.max)!.code;

/** The regime the generator writes one week on, ETF-01 going from `before` to `now`. */
type Files = {
  read: (name: string) => any;
  write: (name: string, value: unknown) => void;
  computedAt: string;
};
function nextWeek(
  before: object[],
  now: object,
  publishFile = true,
  edit?: (files: Files) => void
) {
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
  edit?.({
    read,
    write: (name, value) => fs.writeFileSync(file(name), JSON.stringify(value)),
    computedAt: day(before.length + 1),
  });
  execFileSync('node', ['apps/web/scripts/market-refresh/generate.mjs'], {
    cwd: copy,
    stdio: 'pipe',
  });
  const signals: { groups: { signals: { id: string; week_flows?: object }[] }[] } =
    read('signals.json');
  const shown = signals.groups.flatMap((g) => g.signals).find((s) => s.id === 'ETF-01')!;
  const days = [...before, now].map((_, i) => day(i + 1).slice(0, 10));
  return { regime: read('regime.json'), signals, base, bars: shown.week_flows, days };
}

const { card } = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'apps/web/scripts/market-refresh/templates/week-story.json'),
    'utf8'
  )
);
const paused = { state: 'UNAVAILABLE', points: 0, anchor: null, values: { variant: 'suspended' } };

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
      expect(regime.summary.en.story.card).toContain(
        card[change === 'missing' ? 'gap' : 'back'].en
      );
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

/** What the generator hands to the story (docs #368, PR L): every figure is set here, so the
 *  published week cannot change the answer. */
describe('generate.mjs: the story gets the right week', () => {
  const happened = (r: {
    regime: { summary: Record<string, { story: { happened: string[] } }> };
  }) => r.regime.summary.en.story.happened.join(' ');

  it.each([
    ['pause', [on], paused],
    ['return', [on, paused], on],
  ] as const)(
    'should tell a %s of the ETF data as ours, not the market',
    (key, before, now) => {
      const { regime } = nextWeek([...before], now);
      expect(regime.summary.en.story.card).toContain(card[key].en);
      expect(regime.summary.en.story.happened.join(' ')).not.toContain(
        'big Bitcoin funds than came'
      );
    },
    30_000
  );

  const lastRow = () => path.join(copy, SHARED, 'run-archive.jsonl');
  /** One figure, set now and in the run before. */
  const setBoth = ({ read, write }: Files, id: string, now: object, prior: object) => {
    const computed = read('computed.json');
    Object.assign(
      computed.signals.find((s: Signal) => s.id === id),
      now
    );
    write('computed.json', computed);
    const rows = fs.readFileSync(lastRow(), 'utf8').trim().split('\n');
    const row = JSON.parse(rows.at(-1)!);
    Object.assign(
      row.signals.find((s: Signal) => s.id === id),
      prior
    );
    fs.writeFileSync(lastRow(), `${[...rows.slice(0, -1), JSON.stringify(row)].join('\n')}\n`);
  };
  const nasdaq = (close: number, anchor: string) => ({
    state: 'INACTIVE',
    points: 0,
    anchor,
    values: { close, ema20: 90_000 },
  });

  it('should tell a movement only against the run the score history also has', () => {
    const move = (files: Files) =>
      setBoth(files, 'REL-03', nasdaq(20_000, '2026-11-13'), nasdaq(21_000, '2026-11-06'));
    expect(happened(nextWeek([on], on, true, move))).toContain('from 21,000 to 20,000');
    fs.rmSync(copy, { recursive: true, force: true });
    const lost = nextWeek([on], on, true, (files) => {
      move(files);
      const historical = files.read('historical.json');
      historical.snapshots.pop();
      files.write('historical.json', historical);
    });
    expect(happened(lost)).not.toContain('21,000');
  }, 30_000);

  it("should give a monthly change the month before's price", () => {
    const told = nextWeek([on], on, true, (files) => {
      const prices = path.join(copy, MONTHLY);
      const all = JSON.parse(fs.readFileSync(prices, 'utf8'));
      const [prior, last] = all.BTC.months.slice(-2);
      Object.assign(prior, { close: 90_000 });
      Object.assign(last, { close: 50_000 });
      fs.writeFileSync(prices, JSON.stringify(all));
      const btc = (state: string, anchor: string, close: number) => ({
        state,
        points: state === 'ACTIVE' ? 2 : 0,
        anchor,
        values: { close, ema20: 80_000 },
      });
      setBoth(files, 'BTC-01', btc('INACTIVE', last.ym, 50_000), btc('ACTIVE', prior.ym, 90_000));
    });
    expect(happened(told)).toContain('at US$50,000, after US$90,000 the month before');
  }, 30_000);

  it('should tell the confirmed price of the week, and name its Friday', () => {
    const { regime } = nextWeek([on], on, true, ({ write, read, computedAt }) => {
      const friday = new Date(Date.parse(computedAt));
      do friday.setUTCDate(friday.getUTCDate() - 1);
      while (friday.getUTCDay() !== 5);
      const day = (back: number) =>
        new Date(friday.getTime() - back * 86_400_000).toISOString().slice(0, 10);
      write('btc-week.json', {
        ...read('btc-week.json'),
        from: { date: day(7), usd: 50_000 },
        to: { date: day(0), usd: 45_000 },
      });
    });
    const { story } = regime.summary.en;
    expect(story.happened[0]).toContain('45,000');
    expect(story.price_day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }, 30_000);

  it('should publish a correction by hand, and have --check name a story edited in the file', () => {
    const story = { happened: ['By hand.'], card: ['By hand.'], watching: null, price_day: null };
    const { regime, signals } = nextWeek([on], on, true, ({ write, computedAt }) =>
      write('editorial-override.json', {
        _cycle: computedAt.slice(0, 10),
        'story.en': story,
        'stateView.story.de': story,
      })
    );
    expect(regime.summary.en.story).toEqual(story);
    expect(regime.summary.de.story).not.toEqual(story);
    const macro = (signals.groups as unknown as { id: string; state_view?: StateView }[]).find(
      (g) => g.id === 'macro_environment'
    );
    expect(macro?.state_view?.story.de).toEqual(story);
    const file = path.join(copy, SHARED, 'regime.json');
    regime.summary.es.story.happened[0] = 'Otra cosa.';
    fs.writeFileSync(file, JSON.stringify(regime));
    const { status, stderr } = spawnSync(
      'node',
      ['apps/web/scripts/market-refresh/generate.mjs', '--check'],
      { cwd: copy, encoding: 'utf8' }
    );
    expect([status, stderr]).toEqual([1, expect.stringContaining('regime.summary.es.story')]);
  }, 30_000);
});
