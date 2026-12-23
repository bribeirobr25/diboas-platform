/**
 * "This week" wording only against a run 7±1 days back (2026-10-21, founder
 * decision on the review-gate findings). After a missed Monday the previous
 * run is two weeks old; a change over that span is not "this week".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  beatKey,
  composeStateLead,
  depthKey,
  priorRun,
  STATE_BEAT_ORDER,
} from '../../../../scripts/market-refresh/lib/state-lead.mjs';
import { ETF_VARIANT } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';
import {
  isWeekApart,
  planWeeklyOpener,
  WEEKLY_GAP_DAYS,
} from '../../../../scripts/market-refresh/lib/weekly-opener.mjs';

const TEMPLATES = JSON.parse(
  readFileSync(
    join(__dirname, '../../../../scripts/market-refresh/templates/state-beats.json'),
    'utf8'
  )
);
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
// Weekly readings carry their date: without one nothing may be called a week (#1114).
const THIS_FRIDAY = '2026-10-16';
const LAST_FRIDAY = '2026-10-09';
const now = (state: string) => ({ state, anchor: THIS_FRIDAY, anchorKind: 'weekly' });
const before = (state: string) => ({ state, anchor: LAST_FRIDAY, anchorKind: 'weekly' });
const [active, inactive] = [now('ACTIVE'), now('INACTIVE')];
const [wasActive, wasInactive] = [before('ACTIVE'), before('INACTIVE')];

describe('isWeekApart — 7±1 days', () => {
  it('should accept 6, 7 and 8 days and refuse 5 and 9', () => {
    expect(WEEKLY_GAP_DAYS).toEqual({ min: 6, max: 8 });
    expect(isWeekApart('2026-10-12', '2026-10-17')).toBe(false);
    expect(isWeekApart('2026-10-12', '2026-10-18')).toBe(true);
    expect(isWeekApart('2026-10-12', '2026-10-19T02:07:00Z')).toBe(true);
    expect(isWeekApart('2026-10-12T00:00:00Z', '2026-10-20')).toBe(true);
    expect(isWeekApart('2026-10-12', '2026-10-21')).toBe(false);
    expect(isWeekApart('2026-10-05', '2026-10-19')).toBe(false); // a missed Monday
  });

  it('should refuse a missing or unparseable day', () => {
    expect(isWeekApart(undefined, '2026-10-19')).toBe(false);
    expect(isWeekApart(null, '2026-10-19')).toBe(false);
    expect(isWeekApart('not a day', '2026-10-19')).toBe(false);
  });
});

describe('beats and depth when the previous run is not a week back', () => {
  it('should give a changed condition the NOW beat, an unchanged one HOLD', () => {
    expect(beatKey(active, wasInactive, false)).toBe('nowSupportive');
    expect(beatKey(inactive, wasActive, false)).toBe('nowRestrictive');
    expect(beatKey(active, wasActive, false)).toBe('holdSupportive');
    expect(beatKey(active, wasInactive)).toBe('movedSupportive'); // weekly by default
  });

  it('should never use the fresh depth sentence ("a week earlier")', () => {
    expect(depthKey(active, wasInactive, false)).toBe('supportive');
    expect(depthKey(inactive, wasActive, false)).toBe('restrictive');
    expect(depthKey(active, wasInactive, true)).toBe('freshSupportive');
  });

  it.each([
    ['today has no date', { ...active, anchor: null }, wasInactive],
    ['today has a date that is none', { ...active, anchor: 'soon' }, wasInactive],
    ['the earlier one has no date', active, { ...wasInactive, anchor: undefined }],
    ['the earlier one has a date that is none', active, { ...wasInactive, anchor: '' }],
    [
      'the earlier one is no real day',
      { ...active, anchor: '2026-03-09' },
      { ...wasInactive, anchor: '2026-02-30' },
    ],
    ['neither has one', { state: 'ACTIVE' }, { state: 'INACTIVE' }],
    ['the readings are 14 days apart', active, { ...wasInactive, anchor: '2026-10-02' }],
  ])('should name no week when %s, though the runs are a week apart', (_, today, earlier) => {
    expect(beatKey(today, earlier, true)).toBe('nowSupportive');
    expect(depthKey(today, earlier, true)).toBe('supportive');
    expect(beatKey(today, { ...earlier, state: 'ACTIVE' }, true)).toBe('holdSupportive');
  });

  it('should have a NOW beat for every condition in all four locales, with no time claim', () => {
    for (const id of STATE_BEAT_ORDER) {
      for (const key of ['nowSupportive', 'nowRestrictive']) {
        for (const locale of LOCALES) {
          const text: string = TEMPLATES.beat[id][key][locale];
          expect(text, `${id}.${key}.${locale}`).toBeTruthy();
          expect(text).not.toMatch(/this week|esta semana|nesta semana|diese Woche|—/i);
        }
      }
    }
  });

  it('should render the NOW beat into the lead for a changed condition', () => {
    const ctx = {
      byId: { 'MAC-01': { id: 'MAC-01', ...active } },
      groupTotals: { macro_environment: 1 },
      signalLabels: {},
      groupTpl: {},
    };
    const prior = { 'MAC-01': wasInactive };
    const lead = composeStateLead(ctx, TEMPLATES, 'en', prior, false);
    expect(lead).toContain(TEMPLATES.beat['MAC-01'].nowSupportive.en);
    expect(lead).not.toMatch(/this week/);
    expect(composeStateLead(ctx, TEMPLATES, 'en', prior, true)).toContain('this week');
  });
});

describe('planWeeklyOpener when the previous snapshot is not a week back', () => {
  const base = {
    prior: { score: 9, regime_code: 'CONSTRUCTIVE' },
    score: 10,
    regimeCode: 'CONSTRUCTIVE',
    currentEtf: undefined,
    priorEtf: undefined,
  };

  it('should omit the ordinary openers, which say "this week"', () => {
    expect(planWeeklyOpener({ ...base, weekly: false })).toEqual([]);
    expect(planWeeklyOpener({ ...base, weekly: true }).map((p) => p.key)).toEqual(['moveUp']);
    expect(planWeeklyOpener({ ...base, score: 9, weekly: false })).toEqual([]);
  });

  it('should still disclose a suspension that starts on that cycle ("from this update")', () => {
    const parts = planWeeklyOpener({
      ...base,
      weekly: false,
      currentEtf: {
        id: 'ETF-01',
        state: 'UNAVAILABLE',
        values: { variant: ETF_VARIANT.SUSPENDED },
      },
      priorEtf: { id: 'ETF-01', state: 'ACTIVE', points: 2, values: {} },
    });
    expect(parts.map((p) => p.key)).toEqual(['suspensionStart', 'othersUp']);
  });
});

describe('priorRun — the previous run DAY, with its date', () => {
  it('should return the day and its signals', () => {
    const archive = [
      JSON.stringify({
        run_at: '2026-10-05T06:00:00Z',
        signals: [{ id: 'MAC-01', state: 'ACTIVE' }],
      }),
      JSON.stringify({
        run_at: '2026-10-19T06:00:00Z',
        signals: [{ id: 'MAC-01', state: 'INACTIVE' }],
      }),
    ].join('\n');
    const r = priorRun(archive, '2026-10-19T09:00:00Z');
    expect(r?.day).toBe('2026-10-05');
    expect(r?.signals['MAC-01'].state).toBe('ACTIVE');
    expect(isWeekApart(r?.day, '2026-10-19')).toBe(false);
  });
});
