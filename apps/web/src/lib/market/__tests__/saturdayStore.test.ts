/**
 * The simulator's view of the store as a Saturday collection leaves it (registers 5.983, 5.1157):
 * read between a Tuesday top-up and the next Saturday, the store's newest day says nothing about
 * which week is complete. Synthetic rows only.
 */
import { describe, expect, it } from 'vitest';
import {
  asCollectedOnSaturday,
  completedWeek,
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

  it('should not take the week from Bitcoin, which trades every day', () => {
    expect(asCollectedOnSaturday(store({ btc: csv('2026-12-28') })).saturday).toBe('2026-12-19');
  });

  it('should drop the one top-up row of a series that stopped weeks ago', () => {
    const { csvById } = asCollectedOnSaturday(store({ us10y: csv('2026-11-27', '2026-12-21') }));
    expect(days(csvById.us10y)).toEqual(['2026-11-27']);
  });

  it('should refuse a store whose weekday series hold no dated row', () => {
    const none = csv();
    expect(() =>
      asCollectedOnSaturday(store({ us10y: none, nasdaq_composite: none, gold_spot: none }))
    ).toThrow(/no dated row/);
  });
});
