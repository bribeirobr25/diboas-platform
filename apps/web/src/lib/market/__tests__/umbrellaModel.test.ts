/**
 * Umbrella card model (M3 — plan v3 D-M3-3 + CTO R-1′). Pure derivation —
 * every degraded state assertable without rendering: null feeds degrade ONE
 * card honestly (available:false → the calm unavailable line), never blank,
 * never dropped.
 */

import { MM2_SCORE_FRAGMENT } from '@/lib/market/viewRegistry';
import { describe, it, expect } from 'vitest';
import { umbrellaCardModel } from '../umbrellaModel';
import { MARKET_VIEWS } from '../viewRegistry';
import type { AnalyticsInitialData } from '@/lib/analytics-sdk/types';

const NULL_DATA: AnalyticsInitialData = {
  regime: null,
  historical: null,
  signals: null,
  dataStatus: null,
  methodology: null,
  productDisclaimer: null,
};

const snaps = (...scores: number[]) => ({
  synthetic_seed: false,
  range: '1y',
  snapshots: scores.map((score, i) => ({
    date: `2026-08-0${i + 1}T00:00:00Z`,
    score,
    regime_code: 'NEUTRAL_MIXED',
  })),
});

function scoredData(over: Partial<AnalyticsInitialData>): AnalyticsInitialData {
  return {
    ...NULL_DATA,
    regime: { regime_code: 'NEUTRAL_MIXED' } as AnalyticsInitialData['regime'],
    ...over,
  };
}

describe('scored cards', () => {
  const bitcoin = MARKET_VIEWS.bitcoin;

  it('should carry the band code and week-over-week direction', () => {
    const m = umbrellaCardModel(
      bitcoin,
      scoredData({ historical: snaps(7, 6) as AnalyticsInitialData['historical'] })
    );
    expect(m).toMatchObject({ available: true, bandCode: 'NEUTRAL_MIXED', direction: 'down' });
  });

  it('should refuse a story line that carries the score', () => {
    const m = umbrellaCardModel(
      bitcoin,
      scoredData({
        regime: {
          regime_code: 'NEUTRAL_MIXED',
          summary: {
            story: { happened: ['A.'], watching: null, card: ['Fine.', 'It is 3 of 14.'] },
          },
        } as unknown as AnalyticsInitialData['regime'],
      })
    );
    expect(m.lines).toEqual(['Fine.']);
  });

  it('should report up and held directions', () => {
    const up = umbrellaCardModel(
      bitcoin,
      scoredData({ historical: snaps(5, 8) as AnalyticsInitialData['historical'] })
    );
    const held = umbrellaCardModel(
      bitcoin,
      scoredData({ historical: snaps(6, 6) as AnalyticsInitialData['historical'] })
    );
    expect(up.direction).toBe('up');
    expect(held.direction).toBe('held');
  });

  // 2026-10-18: the cycle a suspension starts compares a point that counted the
  // suspended signal with one that does not; "eased this week" would narrate a
  // data change as a market move. Later cycles compare like with like.
  it('should omit direction on the cycle a suspension starts, and keep it afterwards', () => {
    const regime = (since: string) =>
      ({
        regime_code: 'NEUTRAL_MIXED',
        coverage: { suspended: [{ signal_id: 'ETF-01', points: 2, since }] },
      }) as unknown as AnalyticsInitialData['regime'];
    const starts = umbrellaCardModel(
      bitcoin,
      scoredData({
        regime: regime('2026-08-02'),
        historical: snaps(12, 10) as AnalyticsInitialData['historical'],
      })
    );
    expect(starts.direction).toBeUndefined();
    const later = umbrellaCardModel(
      bitcoin,
      scoredData({
        regime: regime('2026-08-02'),
        historical: snaps(12, 10, 9) as AnalyticsInitialData['historical'],
      })
    );
    expect(later.direction).toBe('down');
  });

  it('should omit direction on the run a pause ends (points can appear without a market move)', () => {
    const at = (returned_on: string | null, ...scores: number[]) =>
      umbrellaCardModel(
        bitcoin,
        scoredData({
          regime: {
            regime_code: 'NEUTRAL_MIXED',
            coverage: {
              suspended: [],
              past_pauses: [
                { signal_id: 'ETF-01', since: '2026-07-01', until: '2026-08-01', returned_on },
              ],
            },
          } as unknown as AnalyticsInitialData['regime'],
          historical: snaps(...scores) as AnalyticsInitialData['historical'],
        })
      ).direction;
    expect(at('2026-08-02', 10, 12)).toBeUndefined();
    expect(at('2026-08-02', 10, 12, 13)).toBe('up');
    expect(at(null, 10, 12)).toBe('up'); // no reading yet: like is compared with like
  });

  it('should show, on that run only, also the sentence saying what the return did to the score', () => {
    const line = (returned_on: string) =>
      umbrellaCardModel(
        bitcoin,
        scoredData({
          regime: {
            regime_code: 'NEUTRAL_MIXED',
            summary: { plain: 'It counts again. It adds no points. The rest follows.' },
            coverage: {
              suspended: [],
              past_pauses: [
                { signal_id: 'ETF-01', since: '2026-07-01', until: '2026-08-01', returned_on },
              ],
            },
          } as unknown as AnalyticsInitialData['regime'],
          historical: snaps(10, 12) as AnalyticsInitialData['historical'],
        })
      ).lines.join(' ');
    expect(line('2026-08-02')).toBe('It counts again. It adds no points.');
    expect(line('2026-07-26')).toBe('It counts again.');
  });

  it('should show no direction and two sentences when a reading went missing or came back', () => {
    const card = (reading_gap?: object) =>
      umbrellaCardModel(
        bitcoin,
        scoredData({
          regime: {
            regime_code: 'NEUTRAL_MIXED',
            summary: { plain: 'We could not read it. Without it, nothing moved. The rest.' },
            coverage: { suspended: [], past_pauses: [], ...(reading_gap && { reading_gap }) },
          } as unknown as AnalyticsInitialData['regime'],
          historical: snaps(4, 2) as AnalyticsInitialData['historical'],
        })
      );
    for (const change of ['missing', 'back']) {
      const shown = card({ signal_id: 'ETF-01', change, points: 2 });
      expect(shown.direction).toBeUndefined();
      expect(shown.lines.join(' ')).toBe('We could not read it. Without it, nothing moved.');
    }
    expect(card().direction).toBe('down');
  });

  it('should omit direction with fewer than two real snapshots or a synthetic seed', () => {
    const one = umbrellaCardModel(
      bitcoin,
      scoredData({ historical: snaps(6) as AnalyticsInitialData['historical'] })
    );
    const seeded = umbrellaCardModel(
      bitcoin,
      scoredData({
        historical: {
          ...snaps(7, 6),
          synthetic_seed: true,
        } as unknown as AnalyticsInitialData['historical'],
      })
    );
    expect(one.available).toBe(true);
    expect(one.direction).toBeUndefined();
    expect(seeded.direction).toBeUndefined();
  });

  it('should carry the first sentence of the plain summary as the card line (view-voice)', () => {
    const m = umbrellaCardModel(
      bitcoin,
      scoredData({
        regime: {
          regime_code: 'NEUTRAL_MIXED',
          summary: { plain: 'The score eased a little this week. More detail follows.' },
        } as unknown as AnalyticsInitialData['regime'],
      })
    );
    expect(m.lines.join(' ')).toBe('The score eased a little this week.');
    // Cycles predating the plain layer: no line, never a crash.
    const bare = umbrellaCardModel(bitcoin, scoredData({}));
    expect(bare.available).toBe(true);
    expect(bare.lines).toEqual([]);
  });

  it('should degrade honestly on a null or unknown regime (R-1′)', () => {
    expect(umbrellaCardModel(bitcoin, NULL_DATA)).toMatchObject({
      available: false,
      slug: 'bitcoin',
    });
    const unknown = umbrellaCardModel(
      bitcoin,
      scoredData({
        regime: { regime_code: 'BANANAS' } as unknown as AnalyticsInitialData['regime'],
      })
    );
    expect(unknown.available).toBe(false);
  });
});

describe('state cards (backdrop)', () => {
  const backdrop = MARKET_VIEWS.backdrop;

  const macroData = (states: [string, string, string]): AnalyticsInitialData => ({
    ...NULL_DATA,
    signals: {
      signal_groups: [
        {
          id: 'macro_environment',
          signals: [
            { id: 'MAC-01', state: states[0] },
            { id: 'MAC-02', state: states[1] },
            { id: 'MAC-03', state: states[2] },
          ],
        },
      ],
    } as unknown as AnalyticsInitialData['signals'],
  });

  it('should derive the three conditions in fixed component order', () => {
    const m = umbrellaCardModel(backdrop, macroData(['ACTIVE', 'INACTIVE', 'ACTIVE']));
    expect(m.available).toBe(true);
    expect(m.conditions).toEqual([
      { id: 'MAC-01', word: 'active' },
      { id: 'MAC-02', word: 'inactive' },
      { id: 'MAC-03', word: 'active' },
    ]);
  });

  // 2026-10-18: UNAVAILABLE used to collapse into `active: false`, which the
  // card renders as the restrictive word ("Dollar firm"). Missing data must
  // never read as an adverse condition.
  it('should mark an UNAVAILABLE condition as not available, never as inactive', () => {
    const m = umbrellaCardModel(backdrop, macroData(['UNAVAILABLE', 'INACTIVE', 'ACTIVE']));
    expect(m.conditions?.[0]).toEqual({ id: 'MAC-01', word: 'unavailable' });
    expect(m.conditions?.[1]).toEqual({ id: 'MAC-02', word: 'inactive' });
  });

  /**
   * 5.305: the version of this test that shipped before 2026-09-12 asserted the
   * 5.174 DEFECT and hid it. It set `summary` to
   * "Macro conditions are mixed: two of three supportive." — points spelled in
   * WORDS — and asserted `lines` equalled it. The real `summary` ends
   * "(2 of 3 points)", so the assertion was strong, precise, and pinned the
   * wrong behaviour (coding-standards §Testing class 3, "Wrong"). The fixtures
   * below now carry the REAL shape of both fields.
   */
  const REAL_SUMMARY =
    'Money conditions are mixed: the dollar and the money in circulation helping, ' +
    'the cost of money not (2 of 3 points).';
  const REAL_LEAD =
    'Money conditions are mixed: the dollar and the money in circulation helping, ' +
    'the cost of money not. The dollar is soft: below its 20-week average, with a weak strength reading.';

  const withCopy = (summary?: string, lead?: string) => {
    const data = macroData(['ACTIVE', 'INACTIVE', 'ACTIVE']);
    const group = (
      data.signals as unknown as {
        signal_groups: { id: string; summary?: string; state_view?: { lead: string } }[];
      }
    ).signal_groups[0];
    if (summary !== undefined) group.summary = summary;
    if (lead !== undefined) group.state_view = { lead };
    return data;
  };

  it('should take the state-view lead, first sentence only (view-voice)', () => {
    const m = umbrellaCardModel(backdrop, withCopy(REAL_SUMMARY, REAL_LEAD));
    expect(m.lines.join(' ')).toBe(
      'Money conditions are mixed: the dollar and the money in circulation helping, ' +
        'the cost of money not.'
    );
  });

  it('should carry NO score fragment on a state card (MM-2, 5.174)', () => {
    // The binding rule: state views carry no score (viewRegistry.ts). The
    // scored `summary` ends with the points parenthetical by design, so reading
    // it here is the defect. Same regex the state-lead guard uses, so the two
    // cannot drift apart.
    const m = umbrellaCardModel(backdrop, withCopy(REAL_SUMMARY, REAL_LEAD));
    expect(m.lines.join(' ')).not.toMatch(MM2_SCORE_FRAGMENT);
  });

  it('should REFUSE a score-carrying summary in the fallback, not publish it', () => {
    // The first version of this test asserted lines === REAL_SUMMARY, a
    // string ending "(2 of 3 points)". That made the fallback path publish the
    // exact defect the fix exists for, and pinned it as acceptable — the 5.114
    // class. MM-2 is structural: there is no payload old enough to justify a
    // score on a state card.
    const m = umbrellaCardModel(backdrop, withCopy(REAL_SUMMARY, undefined));
    expect(m.lines).toEqual([]);
  });

  it('should still fall back to a summary that carries no score', () => {
    // Refusing is about the score, not about the fallback. A pre-state_view
    // payload whose summary is clean is still better than a bare card.
    const clean = 'Money conditions are mixed: the dollar helping, the cost of money not.';
    const m = umbrellaCardModel(backdrop, withCopy(clean, undefined));
    expect(m.lines.join(' ')).toBe(clean);
  });

  it('should leave the card usable without a plain line (it still has conditions)', () => {
    // Why refusing is cheap: the card is not blank without lines.
    const m = umbrellaCardModel(backdrop, withCopy(REAL_SUMMARY, undefined));
    expect(m.available).toBe(true);
    expect(m.conditions?.length).toBeGreaterThan(0);
  });

  it('should degrade honestly when the macro group or a component is missing (R-1′)', () => {
    expect(umbrellaCardModel(backdrop, NULL_DATA).available).toBe(false);
    const partial: AnalyticsInitialData = {
      ...NULL_DATA,
      signals: {
        signal_groups: [{ id: 'macro_environment', signals: [{ id: 'MAC-01', state: 'ACTIVE' }] }],
      } as unknown as AnalyticsInitialData['signals'],
    };
    expect(umbrellaCardModel(backdrop, partial).available).toBe(false);
  });
});
