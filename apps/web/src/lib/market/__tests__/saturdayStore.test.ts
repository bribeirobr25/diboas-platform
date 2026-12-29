/**
 * The simulator's view of the store as a Saturday collection leaves it (registers 5.983, 5.1157):
 * read between a Tuesday top-up and the next Saturday, the store's newest day says nothing about
 * which week is complete. Synthetic rows only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  asCollectedOnSaturday,
  completedWeek,
  classifyStale,
  heldInStore,
  movedAWeek,
} from '../../../../scripts/market-refresh/lib/saturday-store.mjs';

const csv = (...days: string[]) =>
  `date,open,high,low,close,source\n${days.map((d) => `${d},,,,1,x`).join('\n')}\n`;
const days = (text: string) =>
  text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((l) => l.slice(0, 10));
const store = (over: Record<string, string> = {}) => ({
  us10y: csv('2026-12-11', '2026-12-18'),
  nasdaq_composite: csv('2026-12-11', '2026-12-18'),
  gold_spot: csv('2026-12-11', '2026-12-18'),
  dollar_broad: csv('2026-12-04', '2026-12-11'),
  btc: csv('2026-12-18', '2026-12-19'),
  us_m2: csv('2026-10-01', '2026-11-01'),
  ...over,
});

describe('completedWeek: the newest week whose last session is stored', () => {
  it.each([
    ['2026-12-17', '2026-12-11'], // a Thursday that is not the week's last session
    ['2026-12-18', '2026-12-18'],
    ['2026-12-19', '2026-12-18'],
    ['2026-12-20', '2026-12-18'],
    ['2026-12-21', '2026-12-18'], // Monday, as a top-up leaves it
    ['2026-12-23', '2026-12-18'],
    ['2026-12-24', '2026-12-25'], // Christmas Day is closed: Thursday ends the week
    ['2027-01-04', '2027-01-01'],
  ])('should read %s as the week to %s', (day, friday) => {
    expect(completedWeek(day)).toBe(friday);
  });
});

describe('asCollectedOnSaturday', () => {
  it('should read the same Saturday and the same rows with and without a top-up day', () => {
    const plain = asCollectedOnSaturday(store());
    const toppedUp = asCollectedOnSaturday(
      store({
        nasdaq_composite: csv('2026-12-11', '2026-12-18', '2026-12-21'),
        gold_spot: csv('2026-12-11', '2026-12-18', '2026-12-21'),
        dollar_broad: csv('2026-12-04', '2026-12-11', '2026-12-18'),
        btc: csv('2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'),
      })
    );
    expect(plain.saturday).toBe('2026-12-19');
    expect(toppedUp.saturday).toBe('2026-12-19');
    for (const id of Object.keys(plain.csvById))
      expect(days(toppedUp.csvById[id]), id).toEqual(days(plain.csvById[id]));
    // Saturday's own Bitcoin day is not closed yet, and the dollar index is a week behind.
    expect(days(plain.csvById.btc)).toEqual(['2026-12-18']);
    expect(days(toppedUp.csvById.dollar_broad).at(-1)).toBe('2026-12-11');
  });

  it('should keep the week when one series, or all but Bitcoin, stopped weeks ago', () => {
    const old = csv('2026-11-13', '2026-11-20');
    const btc = csv('2026-12-18', '2026-12-21');
    const cases: Record<string, string>[] = [
      { us10y: old },
      { us10y: old, nasdaq_composite: old, gold_spot: old, btc },
    ];
    for (const stopped of cases) {
      const read = asCollectedOnSaturday(store(stopped));
      expect(read.saturday).toBe('2026-12-19');
      expect(days(read.csvById.us10y).at(-1)).toBe('2026-11-20');
    }
  });

  it('should name the newest stored day, so the rows it drops can be checked first', () => {
    const read = asCollectedOnSaturday(store({ gold_spot: csv('2026-12-18', '2026-12-21') }));
    expect(read.newest).toBe('2026-12-21');
    expect(days(read.csvById.gold_spot)).toEqual(['2026-12-18']);
  });

  it('should drop the one top-up row of a series that stopped weeks ago', () => {
    const { csvById } = asCollectedOnSaturday(store({ us10y: csv('2026-11-27', '2026-12-21') }));
    expect(days(csvById.us10y)).toEqual(['2026-11-27']);
  });

  it('should refuse a store whose series that name the week hold no dated row', () => {
    const none = csv();
    expect(() =>
      asCollectedOnSaturday(
        store({ us10y: none, nasdaq_composite: none, gold_spot: none, btc: none })
      )
    ).toThrow(/no dated row/);
  });
});

describe('movedAWeek', () => {
  it('should move every series seven days, the monthly one too, and nothing but its dates', () => {
    const moved = movedAWeek(store());
    expect(days(moved.us10y)).toEqual(['2026-12-18', '2026-12-25']);
    expect(days(moved.us_m2)).toEqual(['2026-10-08', '2026-11-08']);
    expect(moved.us_m2).toBe(csv('2026-10-08', '2026-11-08'));
  });
});

describe('heldInStore: rows the store holds until their check publishes them (5.1198)', () => {
  const withChecks = (reports: Record<string, unknown>) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'held-'));
    fs.mkdirSync(path.join(root, 'checks'));
    for (const [name, body] of Object.entries(reports))
      fs.writeFileSync(
        path.join(root, 'checks', name),
        typeof body === 'string' ? body : JSON.stringify(body)
      );
    return root;
  };

  it("should hold nothing when the store has no checks folder (the simulator's own stores)", () => {
    expect(heldInStore(fs.mkdtempSync(path.join(os.tmpdir(), 'held-')))).toEqual({});
  });

  it('should read each series from the newest report that names it, top-up reports included', () => {
    const root = withChecks({
      '20261226T154724Z.json': {
        series: [
          { id: 'gold_spot', held: 1 },
          { id: 'us10y', held: 0 },
        ],
      },
      '20261229T092356Z.json': { series: [{ id: 'gold_spot', held: 2 }] },
      'accepted-exceptions.json': { series: [{ id: 'us10y', held: 9 }] },
    });
    expect(heldInStore(root)).toEqual({ gold_spot: { held: 2, report: '20261229T092356Z.json' } });
  });

  it('should let a newer report that names a series with nothing held clear it', () => {
    const root = withChecks({
      '20261226T154724Z.json': { series: [{ id: 'gold_spot', held: 1 }] },
      '20261230T090000Z.json': { series: [{ id: 'gold_spot', held: 0 }] },
    });
    expect(heldInStore(root)).toEqual({});
  });

  it('should skip a damaged report and a malformed entry instead of failing', () => {
    const root = withChecks({
      '20261226T154724Z.json': { series: [{ id: 'gold_spot', held: 1 }] },
      '20261229T092356Z.json': '{not json',
      '20261230T090000Z.json': { series: [{ held: 3 }, { id: 'btc', held: 'many' }] },
    });
    expect(heldInStore(root)).toEqual({ gold_spot: { held: 1, report: '20261226T154724Z.json' } });
  });
});

describe('classifyStale: a stale store read as held only when every stale series is held (5.1198)', () => {
  const at = new Date('2026-12-29T00:00:00Z');
  const series = (...days: string[]) => ({
    series: days.map((d) => [new Date(`${d}T00:00:00Z`), 1] as [Date, number]),
  });
  const sources = (over: Record<string, unknown> = {}) => ({
    btc: series('2026-12-28'),
    us10y: series('2026-12-24'),
    dxy: series('2026-12-24'),
    m2: series('2026-11-01'),
    nasdaq: series('2026-12-24'),
    gold: series('2026-12-24'),
    ...over,
  });
  const gold = { gold_spot: { held: 2, report: '20261229T092356Z.json' } };

  it('should call held gold alone held, by its store id', () => {
    expect(classifyStale(sources({ gold: series('2026-12-23') }), at, gold)).toEqual({
      kind: 'held',
      stale: ['gold_spot'],
      held: ['gold_spot'],
      notHeld: [],
    });
  });
  it('should call held gold with a really stale yield stale, naming the yield as not held', () => {
    const v = classifyStale(
      sources({ gold: series('2026-12-23'), us10y: series('2026-12-01') }),
      at,
      gold
    );
    expect(v).toMatchObject({ kind: 'stale', held: ['gold_spot'], notHeld: ['us10y'] });
  });
  it('should call a stale series with nothing held stale', () => {
    expect(classifyStale(sources({ us10y: series('2026-12-01') }), at, {})).toMatchObject({
      kind: 'stale',
      notHeld: ['us10y'],
    });
  });
  it("should not count a check report older than the series' last row as holding it", () => {
    const old = { gold_spot: { held: 2, report: '20261201T000000Z.json' } };
    expect(classifyStale(sources({ gold: series('2026-12-23') }), at, old)).toMatchObject({
      kind: 'stale',
      notHeld: ['gold_spot'],
    });
  });
  it('should never call a store with nothing stale held (a failure that is not about freshness)', () => {
    expect(classifyStale(sources(), at, gold).kind).toBe('stale');
  });
});
