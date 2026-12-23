/**
 * The two presentation rules added with the ETF-01 suspension (2026-10-18):
 * an UNAVAILABLE condition never borrows the restrictive word, and the
 * reduced-coverage notes appear exactly when `regime.coverage` names a
 * suspended signal, with every placeholder filled in every locale.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  conditionWordSuffix,
  coverageNotes,
  editionDate,
  groupsInReadingOrder,
  outageKind,
  regimeLabelMap,
  splitPageName,
} from '../presentationState';

const I18N = join(__dirname, '../../../../../../packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const market = (l: string) => JSON.parse(readFileSync(join(I18N, l, 'market.json'), 'utf8'));
const backdrop = (l: string) =>
  JSON.parse(readFileSync(join(I18N, l, 'market-backdrop.json'), 'utf8'));

describe('conditionWordSuffix', () => {
  it('should map ACTIVE, INACTIVE and UNAVAILABLE to three different words', () => {
    expect(conditionWordSuffix('ACTIVE')).toBe('active');
    expect(conditionWordSuffix('INACTIVE')).toBe('inactive');
    expect(conditionWordSuffix('UNAVAILABLE')).toBe('unavailable');
  });

  it('should treat a missing state as unavailable, never as the restrictive word', () => {
    expect(conditionWordSuffix(undefined)).toBe('unavailable');
  });

  it.each(['STALE', 'ERROR', 'SOMETHING_NEW'])(
    'should read %s as unavailable, because only ACTIVE and INACTIVE are assessed',
    (state) => {
      expect(conditionWordSuffix(state)).toBe('unavailable');
    }
  );

  it.each(LOCALES)('should have an unavailable word for every condition in %s', (l) => {
    expect(backdrop(l).conditions.unavailable).toBeTruthy();
    for (const k of ['dollar', 'rates', 'liquidity']) {
      const c = market(l).umbrella.conditions[k];
      expect(c.unavailable, `${l} umbrella ${k}`).toBeTruthy();
      expect(c.unavailable).not.toBe(c.inactive);
    }
  });
});

const NO_GAP = { gap: '', gapMoves: '' };

describe('coverageNotes', () => {
  const coverage = { suspended: [{ signal_id: 'ETF-01', points: 2, since: '2026-10-19' }] };

  it('should return no notes when nothing is suspended, or when the field is absent', () => {
    const t = { score: 'x {points}', chart: 'y {date}', pause: 'z {since} {date}', ...NO_GAP };
    expect(coverageNotes({ suspended: [] }, 14, 'en', t)).toEqual({ score: null, chart: null });
    expect(coverageNotes(undefined, 14, 'en', t)).toEqual({ score: null, chart: null });
  });

  it.each(LOCALES)('should fill every placeholder in the %s sentences', (l) => {
    const d = market(l).dashboard;
    const notes = coverageNotes(coverage, 14, l, {
      score: d.coverageNote,
      chart: d.chartCoverageNote,
      pause: d.chartPauseNote,
      gap: d.chartGapNote,
      gapMoves: d.chartGapMovesNote,
    });
    expect(notes.score).toContain('2');
    expect(notes.score).toContain('14');
    expect(notes.chart).toContain('2026');
    for (const n of [notes.score, notes.chart]) {
      expect(n).not.toMatch(/\{\w+\}/);
      expect(n).not.toContain('—');
    }
  });

  it('should date the chart note in the reader’s locale, from UTC', () => {
    const t = { score: '', chart: '{date}', pause: '', ...NO_GAP };
    expect(coverageNotes(coverage, 14, 'en', t).chart).toBe('October 19, 2026');
    expect(coverageNotes(coverage, 14, 'de', t).chart).toBe('19. Oktober 2026');
  });
});

describe('coverageNotes: a pause that ended (plan MP-12)', () => {
  const past = { signal_id: 'ETF-01', since: '2026-10-19', until: '2026-12-16', returned_on: null };

  it.each(LOCALES)('should keep the chart note, and no score note, in %s', (l) => {
    const d = market(l).dashboard;
    const notes = coverageNotes({ suspended: [], past_pauses: [past] }, 14, l, {
      score: d.coverageNote,
      chart: d.chartCoverageNote,
      pause: d.chartPauseNote,
      gap: d.chartGapNote,
      gapMoves: d.chartGapMovesNote,
    });
    expect(notes.score).toBeNull();
    expect(notes.chart).toMatch(/19[^{}]*16/);
    expect(notes.chart).not.toMatch(/\{\w+\}/);
  });

  it('should name an earlier pause and the current one, each with its own dates', () => {
    const t = { score: 's', chart: 'now {date}.', pause: 'then {since} to {date}.', ...NO_GAP };
    const both = {
      suspended: [{ signal_id: 'ETF-01', points: 2, since: '2027-01-05' }],
      past_pauses: [past],
    };
    expect(coverageNotes(both, 14, 'en', t).chart).toBe(
      'then October 19, 2026 to December 16, 2026. now January 5, 2027.'
    );
  });
});

describe('coverageNotes — scoped to the ETF flow indicator (2026-10-18)', () => {
  it('should not lend the ETF sentences to another suspended signal', () => {
    const t = { score: 'x {points}', chart: 'y {date}', pause: 'z {since} {date}', ...NO_GAP };
    const other = { suspended: [{ signal_id: 'MAC-03', points: 1, since: '2026-11-02' }] };
    expect(coverageNotes(other, 14, 'en', t)).toEqual({ score: null, chart: null });
  });

  it('should find the ETF-01 entry wherever it sits in the list', () => {
    const t = { score: 'x {points}', chart: 'y {date}', pause: 'z {since} {date}', ...NO_GAP };
    const both = {
      suspended: [
        { signal_id: 'MAC-03', points: 1, since: '2026-11-02' },
        { signal_id: 'ETF-01', points: 2, since: '2026-10-19' },
      ],
    };
    expect(coverageNotes(both, 14, 'en', t).score).toBe('x 2');
  });
});

describe('regimeLabelMap', () => {
  it.each(LOCALES)('should translate every band in %s, never echoing the code', (l) => {
    const labels = market(l).dashboard.regimeLabels as Record<string, string>;
    const map = regimeLabelMap((key, fallback) => {
      const leaf = key.replace('dashboard.regimeLabels.', '');
      return labels[leaf] ?? fallback;
    });
    for (const [code, label] of Object.entries(map)) {
      expect(label, `${l} ${code}`).toBeTruthy();
      expect(label).not.toBe(code);
      expect(label).toBe(labels[code]);
    }
  });
});

describe('coverageNotes: a run without a reading (plan MP-12)', () => {
  const week = (day: string, moves_score: boolean) => ({ signal_id: 'ETF-01', day, moves_score });
  const notes = (l: (typeof LOCALES)[number], ...unread_weeks: ReturnType<typeof week>[]) => {
    const d = market(l).dashboard;
    return coverageNotes({ suspended: [], unread_weeks }, 14, l, {
      score: d.coverageNote,
      chart: d.chartCoverageNote,
      pause: d.chartPauseNote,
      gap: d.chartGapNote,
      gapMoves: d.chartGapMovesNote,
    });
  };

  it('should name the day, and never blame a gap that could not move the score', () => {
    expect(notes('en', week('2026-12-29', false))).toEqual({
      score: null,
      chart:
        'On December 29, 2026, we had no reading for the fund-flow measure, so it is not part of the score there.',
    });
  });

  it('should read ETF-01’s runs only', () => {
    const other = { ...week('2026-12-29', true), signal_id: 'BTC-01' };
    expect(notes('en', other).chart).toBeNull();
  });

  it('should add the second sentence only for the gaps that can move the score', () => {
    const { chart } = notes('en', week('2026-12-29', false), week('2027-01-12', true));
    expect(chart).toContain('On December 29, 2026 and January 12, 2027, we had');
    expect(chart).toContain('around this gap (January 12, 2027) can come');
  });

  it('should give each Spanish date its article and open with a capital', () => {
    expect(notes('es', week('2026-12-29', false), week('2027-01-05', false)).chart).toMatch(
      /^El 29 de diciembre de 2026 y el 5 de enero de 2027 no tuvimos/
    );
  });

  it.each(LOCALES)('should leave no slot open in %s', (l) => {
    expect(notes(l, week('2026-12-29', true)).chart).not.toMatch(/\{\w+\}/);
  });
});

describe('the page header and order (docs #368)', () => {
  it('should write the edition date in words, in UTC, or nothing', () => {
    expect(editionDate('2026-12-22T23:59:00Z', 'en')).toBe('December 22, 2026');
    expect(editionDate('2026-12-22T00:01:00Z', 'de')).toBe('22. Dezember 2026');
    expect(editionDate(undefined, 'en')).toBeNull();
    expect(editionDate('not a date', 'en')).toBeNull();
  });

  it('should accent what the page is about, and lose no character of its name', () => {
    expect(splitPageName('Adelaide Market: Makro-Umfeld')).toEqual({
      start: 'Adelaide Market:',
      accent: 'Makro-Umfeld',
    });
    expect(splitPageName('Adelaide Market')).toEqual({ start: 'Adelaide', accent: 'Market' });
    expect(splitPageName('Market')).toEqual({ start: '', accent: 'Market' });
  });

  it('should put the big funds last and keep the other groups in order', () => {
    const groups = ['btc_structure', 'institutional_demand', 'macro_environment'].map((id) => ({
      id,
    }));
    expect(groupsInReadingOrder(groups as never).map((g) => g.id)).toEqual([
      'btc_structure',
      'macro_environment',
      'institutional_demand',
    ]);
  });

  it('should judge each page by the data it is made of (5.684)', () => {
    const measured = (...ids: string[]) =>
      [{ id: 'macro_environment', signals: ids.map((id) => ({ id })) }] as never;
    const macro = measured('MAC-01', 'MAC-02', 'MAC-03');
    const two = measured('MAC-01', 'MAC-03');
    expect(outageKind('state', { hasRegime: true, signalGroups: two })).toBe('partial');
    const empty = [{ id: 'macro_environment', signals: [] }] as never;
    expect(outageKind('state', { hasRegime: false, signalGroups: macro })).toBeNull();
    expect(outageKind('state', { hasRegime: true, signalGroups: undefined })).toBe('full');
    expect(outageKind('state', { hasRegime: true, signalGroups: empty })).toBe('full');
    expect(outageKind('scored', { hasRegime: false, signalGroups: macro })).toBe('full');
    expect(outageKind('scored', { hasRegime: true, signalGroups: undefined })).toBe('partial');
    expect(outageKind('scored', { hasRegime: true, signalGroups: macro })).toBeNull();
  });
});
