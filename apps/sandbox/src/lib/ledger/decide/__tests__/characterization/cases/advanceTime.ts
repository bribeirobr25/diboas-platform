/**
 * ⛑ LEDGER-CHAR-1 · row 9, `advanceTime` (plan P12 §4.1, D12: moved alone, last, in PR-3).
 *
 * Every history is LITERAL-dated (never the defi fixture calendar, which reads the real clock:
 * `fixtures.ts:153`), and one crosses Berlin's daylight-saving change on 2026-10-25, since the
 * epoch arithmetic in `decide/advanceTime.ts` runs on the history's dates.
 */
import type { DataStamp, ProtocolApyHistory, ProtocolId, ProtocolPriceHistory } from '@diboas/defi';
import { HISTORY_SETTLE_DAYS_MAX } from '@/lib/market/historyWindow';
import type { CaseDef } from '../harness';
import { history } from '../seed';

const STAMP: DataStamp = {
  source: 'fixture',
  origin: 'MODELLED',
  asOf: '2026-12-31',
  observedAt: null,
  fallbackUsed: false,
  fixtureVersion: 'characterization-1',
};

const day = (start: string, i: number) => {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return d.toISOString().slice(0, 10);
};

function apy(protocolId: ProtocolId, start: string, days: number, base = 5): ProtocolApyHistory {
  return {
    protocolId,
    points: Array.from({ length: days }, (_, i) => ({
      date: day(start, i),
      apyPercent: base + (i % 7) * 0.25,
    })),
    stamp: STAMP,
  };
}

function price(
  protocolId: ProtocolId,
  start: string,
  days: number,
  from = 1
): ProtocolPriceHistory {
  return {
    protocolId,
    // Up and down, so a market leg can fall (the lesson `5.105` exists for).
    points: Array.from({ length: days }, (_, i) => ({
      date: day(start, i),
      priceUsd: from * (1 + 0.01 * Math.sin(i / 3)),
    })),
    stamp: STAMP,
  };
}

const live = <T extends { stamp: unknown; protocolId: unknown }>(hs: T[]): T[] =>
  hs.map((h) => ({
    ...h,
    stamp: {
      ...(h.stamp as object),
      source:
        'points' in h &&
        (h as { points: { apyPercent?: number }[] }).points[0]?.apyPercent !== undefined
          ? 'defillama'
          : 'coingecko',
      origin: 'OBSERVED',
      fixtureVersion: null,
    },
  }));
const undated = <T extends { points: { date: string }[] }>(hs: T[]): T[] =>
  hs.map((h) => ({ ...h, points: h.points.map((p) => ({ ...p, date: '' })) }));

/** Prices that are dated but not prices, from the first day or for the first `days` days. */
const zeroPrices = (hs: ProtocolPriceHistory[], days = Number.POSITIVE_INFINITY) =>
  hs.map((h) => ({
    ...h,
    points: h.points.map((p, i) => (i < days ? { ...p, priceUsd: 0 } : p)),
  }));

const START = '2026-01-01';
const LONG = 420;
/** Enough days for the cases added in S1a PR-3·0 (their longest window ends on day 95). */
const SHORT = 110;
const lending = (start = START, days = LONG) => [
  apy('skySsr', start, days),
  apy('aaveV3', start, days, 4),
  apy('compoundV3', start, days, 3),
];
const market = (start = START, days = LONG) => [
  price('sanctumInf', start, days, 1.2),
  price('jupiterJlp', start, days, 4),
];

/** A goal with an open lending position (safeHarbor) and an open market one (stableGrowth). */
const invested = () =>
  history()
    .grant()
    .goal('g1')
    .fund('g1', '4000.00')
    .enterV2('g1', 'p1', '1000.00', 'safeHarbor')
    .enterV2('g1', 'p2', '1000.00', 'stableGrowth');
const withRecurring = () =>
  invested().add('RecurringSet', {
    goalId: 'g1',
    positionId: 'p1',
    monthlyAmount: '100.00',
    startSimDay: 0,
  });

const emitted = { expected: 'emitted' };
const threw = { expected: 'throw' };

const advance = (
  id: string,
  seed: ReturnType<typeof history>,
  days: number,
  source: 'real' | 'machine',
  apyH = lending(),
  priceH = market(),
  label: { expected: string } = emitted
): CaseDef => ({
  id,
  row: 9,
  label,
  seed: seed.get(),
  run: ({ ledger }) => ledger.advanceTime(days, apyH, source, priceH),
});

/** A machine advance over the short series. */
const short = (id: string, seed: ReturnType<typeof history>, days: number) =>
  advance(id, seed, days, 'machine', lending(START, SHORT), market(START, SHORT));
/** The same positions with a replay epoch already pinned. */
const pinned = (replayEpoch: string) =>
  invested().add('TimeAdvanced', { days: 0, source: 'machine', replayEpoch } as never);
/** Live series that name `source` as their provider. */
const sourced = <T extends { stamp: DataStamp }>(hs: T[], source: DataStamp['source']): T[] =>
  hs.map((h) => ({
    ...h,
    stamp: { ...h.stamp, source, origin: 'OBSERVED', fixtureVersion: null },
  }));

export const advanceTimeCases: CaseDef[] = [
  advance('advance-machine-30', invested(), 30, 'machine'),
  advance('advance-machine-365', invested(), 365, 'machine'),
  advance('advance-machine-1', invested(), 1, 'machine'),
  advance('advance-machine-0', invested(), 0, 'machine'),
  advance('advance-real-3', invested(), 3, 'real'),
  /* S1b, accepted today: a real settle repeated on the same day (the hook skips < 1 day). */
  advance('advance-accepted-today-real-zero-days', invested().advance(3, 'real'), 0, 'real'),
  advance('advance-real-max-settle-gap', withRecurring(), HISTORY_SETTLE_DAYS_MAX, 'real'),
  advance('advance-no-positions', history().grant().goal('g1'), 30, 'machine'),
  advance('advance-uninitialized', history(), 30, 'machine'),
  advance('advance-recurring-due', withRecurring(), 95, 'machine'),
  advance(
    'advance-recurring-working-short',
    history()
      .grant('150.00')
      .goal('g1')
      .fund('g1', '100.00')
      .enterV2('g1', 'p1', '100.00')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '40.00',
        startSimDay: 0,
      }),
    120,
    'machine'
  ),
  advance(
    'advance-paused-goal-schedule-inert',
    withRecurring().add('GoalPaused', { goalId: 'g1', expectedVersion: 0 }),
    95,
    'machine'
  ),
  advance('advance-missing-market-history', invested(), 30, 'machine', lending(), []),
  advance(
    'advance-missing-lending-leg',
    invested(),
    30,
    'machine',
    [apy('skySsr', START, LONG)],
    market()
  ),
  advance(
    'advance-undated-corpus',
    invested(),
    30,
    'machine',
    lending().map((h) => ({ ...h, points: h.points.map((p) => ({ ...p, date: '' })) })),
    []
  ),
  advance(
    'advance-undated-corpus-real',
    invested(),
    30,
    'real',
    lending().map((h) => ({ ...h, points: h.points.map((p) => ({ ...p, date: '' })) })),
    []
  ),
  advance('advance-single-price-point', invested(), 30, 'machine', lending(), [
    price('sanctumInf', START, 1),
    price('jupiterJlp', START, 1),
  ]),
  advance(
    'advance-short-window',
    invested(),
    400,
    'machine',
    lending(START, 60),
    market(START, 60)
  ),
  advance(
    'advance-epoch-pinned',
    invested().add('TimeAdvanced', {
      days: 30,
      source: 'machine',
      replayEpoch: '2026-01-02',
    } as never),
    30,
    'machine'
  ),
  advance('advance-after-real-settle', invested().advance(10, 'real'), 30, 'machine'),
  /* The window crosses Berlin's daylight-saving change on 2026-10-25 (plan §4.1, final check L1). */
  advance(
    'advance-dst-crossing',
    invested(),
    20,
    'machine',
    lending('2026-10-15', 60),
    market('2026-10-15', 60)
  ),
  advance(
    'advance-unknown-strategy-position',
    history().grant().goal('g1').fund('g1', '500.00').enterV2('g1', 'px', '100.00', 'nope'),
    30,
    'machine'
  ),
  /* A schedule whose goal is gone (the schedule filter's `false` branch): inert, like a paused one. */
  advance(
    'advance-orphan-schedule',
    invested().add('RecurringSet', {
      goalId: 'g-gone',
      positionId: 'p1',
      monthlyAmount: '50.00',
      startSimDay: 0,
    }),
    95,
    'machine'
  ),
  /* Planner branches (plan §4.1, PR-3's bar recorded here, on today's code): */
  advance(
    'advance-two-schedules-same-day',
    invested()
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p2',
        monthlyAmount: '30.00',
        startSimDay: 0,
      })
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '20.00',
        startSimDay: 0,
      }),
    65,
    'machine'
  ),
  advance(
    'advance-zero-schedule',
    invested().add('RecurringSet', {
      goalId: 'g1',
      positionId: 'p1',
      monthlyAmount: '0.00',
      startSimDay: 0,
    }),
    65,
    'machine'
  ),
  advance('advance-live-sources', invested(), 30, 'machine', live(lending()), live(market())),
  advance(
    'advance-live-lending-only',
    history().grant().goal('g1').fund('g1', '2000.00').enterV2('g1', 'p1', '1000.00', 'safeHarbor'),
    30,
    'machine',
    live(lending()),
    []
  ),
  advance(
    'advance-live-mixed-sources',
    invested(),
    30,
    'machine',
    [...live(lending()).slice(0, 2), lending()[2]!],
    live(market())
  ),
  advance(
    'advance-undated-everything',
    invested(),
    30,
    'machine',
    undated(lending()),
    undated(market())
  ),
  advance(
    'advance-unresolved-strategy-schedule',
    history()
      .grant()
      .goal('g1')
      .fund('g1', '500.00')
      .enterV2('g1', 'px', '100.00', 'nope')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'px',
        monthlyAmount: '10.00',
        startSimDay: 0,
      }),
    65,
    'machine'
  ),
  advance(
    'advance-window-past-history',
    invested().add('TimeAdvanced', {
      days: 50,
      source: 'machine',
      replayEpoch: '2026-01-02',
    } as never),
    30,
    'machine',
    lending(START, 60),
    market(START, 60)
  ),
  advance(
    'advance-real-after-machine-epoch',
    invested().add('TimeAdvanced', {
      days: 30,
      source: 'machine',
      replayEpoch: '2026-01-02',
    } as never),
    12,
    'real'
  ),
  advance(
    'advance-two-schedules-same-day-ordered',
    invested()
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '20.00',
        startSimDay: 0,
      })
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p2',
        monthlyAmount: '30.00',
        startSimDay: 0,
      }),
    65,
    'machine'
  ),
  advance(
    'advance-live-window-outside-series',
    invested().add('TimeAdvanced', {
      days: 50,
      source: 'machine',
      replayEpoch: '2026-01-02',
    } as never),
    30,
    'machine',
    live(lending(START, 60)),
    live(market(START, 60))
  ),
  advance(
    'advance-no-leg-covers-one-undated',
    invested().add('TimeAdvanced', {
      days: 50,
      source: 'machine',
      replayEpoch: '2026-01-02',
    } as never),
    30,
    'machine',
    lending(START, 60),
    undated(market())
  ),
  advance(
    'advance-v1-position',
    history().grant().goal('g1').fund('g1', '500.00').enterV1('g1', 'p1', '99.50'),
    30,
    'machine'
  ),
  advance('advance-nan-days', invested(), Number.NaN, 'machine', lending(), market(), threw),
  {
    id: 'advance-histories-not-array',
    row: 9,
    label: threw,
    seed: invested().get(),
    run: ({ ledger }) => ledger.advanceTime(30, 'x' as never, 'machine', market()),
  },
  {
    id: 'advance-history-without-points',
    row: 9,
    label: threw,
    seed: invested().get(),
    run: ({ ledger }) =>
      ledger.advanceTime(
        30,
        [{ protocolId: 'skySsr', stamp: STAMP } as never],
        'machine',
        market()
      ),
  },
  {
    id: 'advance-price-history-without-stamp',
    row: 9,
    label: threw,
    seed: invested().get(),
    run: ({ ledger }) =>
      ledger.advanceTime(30, lending(), 'machine', [
        {
          protocolId: 'sanctumInf',
          points: [
            { date: START, priceUsd: 1 },
            { date: day(START, 1), priceUsd: 1.1 },
          ],
        } as never,
      ]),
  },
  {
    id: 'advance-default-source-and-prices',
    row: 9,
    label: emitted,
    seed: invested().get(),
    run: ({ ledger }) => ledger.advanceTime(30, lending()),
  },
  /* A long realistic history: months of deposits, a pause and resume, a refused event, an
     existing replay epoch, then a real advance at the maximum settle gap (plan §4.1). */
  {
    id: 'advance-long-realistic-history',
    row: 9,
    label: emitted,
    seed: withRecurring()
      .add('TimeAdvanced', { days: 60, source: 'machine', replayEpoch: '2026-01-02' } as never)
      .add('GoalPaused', { goalId: 'g1', expectedVersion: 0 })
      .add('GoalPaused', { goalId: 'g1', expectedVersion: 0 })
      .add('GoalResumed', { goalId: 'g1', expectedVersion: 1 })
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p2',
        monthlyAmount: '25.50',
        startSimDay: 60,
      })
      .get(),
    run: ({ ledger }) => ledger.advanceTime(HISTORY_SETTLE_DAYS_MAX, lending(), 'real', market()),
  },

  /* ── Added by S1a PR-3·0 (plan P12b B2), recorded on the code before `advanceTime` moves. ── */

  /* A schedule on a position that resolves in the catalogue but cannot be replayed: its deposits
     still fire. Passing the replayable positions as the catalogue ones drops them (sabotage ee). */
  advance(
    'advance-unreplayable-recurring',
    withRecurring().add('RecurringSet', {
      goalId: 'g1',
      positionId: 'p2',
      monthlyAmount: '75.00',
      startSimDay: 0,
    }),
    95,
    'machine',
    lending(START, SHORT),
    []
  ),
  /* A history that is there but empty is no history: no accrual, and no refused span either. */
  advance('advance-empty-points-market', invested(), 30, 'machine', lending(START, SHORT), [
    price('sanctumInf', START, 0),
    price('jupiterJlp', START, SHORT, 4),
  ]),
  advance(
    'advance-empty-points-lending',
    invested(),
    30,
    'machine',
    [apy('skySsr', START, SHORT), apy('aaveV3', START, 0), apy('compoundV3', START, SHORT, 3)],
    market(START, SHORT)
  ),
  /* The window opens after Berlin's March change, seventy machine days past the epoch: local-date
     arithmetic lands on the day before (sabotage dd; an October change cannot move a UTC date). */
  advance(
    'advance-dst-spring-prior-days',
    invested().add('TimeAdvanced', {
      days: 70,
      source: 'machine',
      replayEpoch: '2026-01-20',
    } as never),
    5,
    'machine',
    lending(START, SHORT),
    market(START, SHORT)
  ),
  /* A day is missing from every series inside the window: no calendar evidence. */
  advance(
    'advance-gapped-series',
    invested(),
    30,
    'machine',
    lending(START, SHORT).map((h) => ({ ...h, points: h.points.filter((_, i) => i !== 12) })),
    market(START, SHORT).map((h) => ({ ...h, points: h.points.filter((_, i) => i !== 12) }))
  ),
  /* The later-named position is held first and the pool holds 120.00 for two 80.00 schedules: one
     day's deposits are granted in position-id order (p1 80, p2 40). */
  advance(
    'advance-positions-reverse-order',
    history()
      .grant('2220.00')
      .goal('g1')
      .fund('g1', '2100.00')
      .enterV2('g1', 'p2', '1000.00', 'stableGrowth')
      .enterV2('g1', 'p1', '1000.00', 'safeHarbor')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p2',
        monthlyAmount: '80.00',
        startSimDay: 0,
      })
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '80.00',
        startSimDay: 0,
      }),
    65,
    'machine',
    lending(START, SHORT),
    market(START, SHORT)
  ),
  /* A schedule below one cent: the projection stores it as 0.00, so nothing is granted or booked. */
  advance(
    'advance-subcent-schedule',
    invested().add('RecurringSet', {
      goalId: 'g1',
      positionId: 'p1',
      monthlyAmount: '0.004',
      startSimDay: 0,
    }),
    65,
    'machine',
    lending(START, SHORT),
    market(START, SHORT)
  ),
  /* `5.1063`, pinned (S1b changes it): prices that are dated but unusable are booked as flat, and one
     such leg makes the whole position lose its window, so its other legs replay the newest days. */
  ...(
    [
      ['advance-all-invalid-prices', 'machine', zeroPrices(market(START, SHORT))],
      ['advance-all-invalid-prices-real', 'real', zeroPrices(market(START, SHORT))],
      /* Only the days the window needs are unusable: carried forward, the span reads as covered. */
      ['advance-window-invalid-prices', 'machine', zeroPrices(market(START, SHORT), 40)],
    ] as const
  ).map(([id, source, prices]) => ({
    ...advance(id, invested(), 30, source, lending(START, SHORT), prices),
    pinnedDefect: '5.1063',
  })),
  /* The unusable leg beside one that moves: the lending leg's newest days differ from the window's. */
  {
    ...advance(
      'advance-invalid-leg-beside-moving-leg',
      invested(),
      30,
      'machine',
      lending(START, SHORT).map((h) => ({
        ...h,
        points: h.points.map((p, i) => ({ ...p, apyPercent: i < SHORT / 2 ? 2 : 12 })),
      })),
      zeroPrices(market(START, SHORT))
    ),
    pinnedDefect: '5.1063',
  },

  /* ── One case per mistake the PR-3·0 mutation review made that every family let through. ── */

  /* What a position earned before is part of the value it earns on. */
  short(
    'advance-prior-accrual',
    invested().add('AccrualApplied', {
      positionId: 'p1',
      fromSimDay: 0,
      toSimDay: 0,
      earnings: '250.00',
      apySource: 'fixture',
    }),
    30
  ),
  /* The epoch is the LATEST of the series' first replayable days, whatever their order. */
  advance(
    'advance-later-starting-series',
    invested(),
    15,
    'machine',
    [apy('skySsr', START, 45), apy('aaveV3', '2026-01-20', 26, 4), apy('compoundV3', START, 45, 3)],
    market(START, 45)
  ),
  advance(
    'advance-points-newest-first',
    invested(),
    15,
    'machine',
    lending(START, 45).map((h) => ({ ...h, points: [...h.points].reverse() })),
    market(START, 45)
  ),
  /* One price point yields no factor, so it never moves the epoch. */
  advance('advance-single-later-price-point', invested(), 15, 'machine', lending(START, 60), [
    price('sanctumInf', '2026-02-15', 1),
    price('jupiterJlp', '2026-02-15', 1),
  ]),
  /* A pinned epoch is evidence of a calendar even when today's corpus is undated. */
  advance(
    'advance-pinned-epoch-undated-corpus',
    pinned('2026-01-02'),
    15,
    'machine',
    undated(lending(START, 45)),
    undated(market(START, 45))
  ),
  short(
    'advance-accomplished-goal-schedule-inert',
    withRecurring().add('GoalAccomplished', {
      goalId: 'g1',
      disposition: 'kept-working',
      expectedVersion: 0,
    }),
    35
  ),
  /* Deposits come from Working alone, never from Floor or Cushion. */
  short(
    'advance-recurring-split-pool',
    history()
      .grant('5000.00')
      .add('JobsSplitSet', { floorPercent: 40, cushionPercent: 10, workingPercent: 50 })
      .goal('g1')
      .fund('g1', '2000.00')
      .enterV2('g1', 'p1', '1000.00', 'safeHarbor')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '300.00',
        startSimDay: 0,
      }),
    65
  ),
  /* The source is recorded as it is, whichever provider it names (`5.440`). */
  advance(
    'advance-other-provider',
    invested(),
    15,
    'machine',
    sourced(lending(START, 45), 'coingecko'),
    sourced(market(START, 45), 'defillama')
  ),
  /* Two series for one protocol: the later one is used. */
  advance(
    'advance-duplicate-series',
    invested(),
    15,
    'machine',
    [...lending(START, 45), apy('skySsr', START, 45, 11)],
    [
      ...market(START, 45),
      {
        ...price('sanctumInf', START, 45),
        points: Array.from({ length: 45 }, (_, i) => ({
          date: day(START, i),
          priceUsd: 1 + i * 0.02,
        })),
      },
    ]
  ),
  /* A refused span still books the deposit due inside it. */
  advance(
    'advance-refused-span-deposit',
    withRecurring(),
    95,
    'machine',
    lending(START, 50),
    market(START, 50)
  ),
  /* A position the catalogue does not know reserves nothing from the shared pool. */
  short(
    'advance-unknown-strategy-shared-pool',
    history()
      .grant('2200.00')
      .goal('g1')
      .fund('g1', '2100.00')
      .enterV2('g1', 'a0', '100.00', 'nope')
      .enterV2('g1', 'p1', '1000.00', 'safeHarbor')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'a0',
        monthlyAmount: '80.00',
        startSimDay: 0,
      })
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p1',
        monthlyAmount: '80.00',
        startSimDay: 0,
      }),
    35
  ),
  /* A second advance books only its own days' deposits for a position that could not be replayed: the
     pool holds 100.00, so days walked twice would leave 20.00 of the 40.00 due. */
  advance(
    'advance-second-unreplayable',
    history()
      .grant('2200.00')
      .goal('g1')
      .fund('g1', '2100.00')
      .enterV2('g1', 'p2', '1000.00', 'stableGrowth')
      .add('RecurringSet', {
        goalId: 'g1',
        positionId: 'p2',
        monthlyAmount: '40.00',
        startSimDay: 0,
      })
      .advance(60),
    35,
    'machine',
    lending(START, SHORT),
    []
  ),
  short(
    'advance-schedule-starts-later',
    invested().add('RecurringSet', {
      goalId: 'g1',
      positionId: 'p1',
      monthlyAmount: '60.00',
      startSimDay: 10,
    }),
    65
  ),
  short('advance-ends-on-deposit-day', withRecurring(), 30),
  /* Provenance is the weakest leg's: a fixture market leg makes an all-live lending span fixture. */
  advance(
    'advance-live-lending-fixture-market',
    invested(),
    15,
    'machine',
    live(lending(START, 45)),
    market(START, 45)
  ),
  advance(
    'advance-two-live-lending-sources',
    invested(),
    15,
    'machine',
    [
      ...sourced(lending(START, 45).slice(0, 2), 'defillama'),
      ...sourced(lending(START, 45).slice(2), 'coingecko'),
    ],
    sourced(market(START, 45), 'coingecko')
  ),
  /* A schedule's deposit is booked under the schedule's goal. */
  short(
    'advance-schedule-under-other-goal',
    invested().goal('g2').add('RecurringSet', {
      goalId: 'g2',
      positionId: 'p1',
      monthlyAmount: '60.00',
      startSimDay: 0,
    }),
    35
  ),
  /* No leg covers: a missing calendar outranks a window outside the series. */
  advance(
    'advance-gapped-market-short-lending',
    invested(),
    30,
    'machine',
    lending(START, 10),
    market(START, 60).map((h) => ({ ...h, points: h.points.filter((_, i) => i !== 12) }))
  ),
  /* A price factor needs the day before the window opens. */
  advance(
    'advance-window-opens-on-first-price',
    pinned(START),
    15,
    'machine',
    lending(START, 45),
    market(START, 45)
  ),
  advance(
    'advance-window-opens-on-first-price-short-lending',
    pinned(START),
    30,
    'machine',
    lending(START, 20),
    market(START, 45)
  ),
  /* One unusable price among good ones is carried forward (`5.209`), never a factor of zero. */
  advance(
    'advance-one-zero-price',
    invested(),
    15,
    'machine',
    lending(START, 45),
    market(START, 45).map((h) => ({
      ...h,
      points: h.points.map((p, i) => (i === 8 ? { ...p, priceUsd: 0 } : p)),
    }))
  ),

  /* ── From the trial move (PR-3·0 review): realistic slips while moving the function. ── */

  /* An unknown strategy held first does not stop the positions after it. */
  short(
    'advance-unknown-strategy-first',
    history()
      .grant()
      .goal('g1')
      .fund('g1', '1500.00')
      .enterV2('g1', 'p0', '100.00', 'nope')
      .enterV2('g1', 'p1', '1000.00', 'safeHarbor'),
    15
  ),
  /* The epoch reads every series given, also one a later series for the same protocol replaces. */
  advance(
    'advance-duplicate-lending-series-later-start',
    invested(),
    15,
    'machine',
    [apy('skySsr', '2026-01-20', 26), ...lending(START, 45)],
    market(START, 45)
  ),
  /* A position closed before the advance neither earns nor deposits. */
  short(
    'advance-closed-position',
    withRecurring().add('StrategyExited', {
      positionId: 'p2',
      goalId: 'g1',
      grossAmount: '1000.00',
      schemaVersion: 2,
      modeledExitFee: '3.90',
      modeledNetworkFee: '0.50',
    }),
    35
  ),
  /* S1b, accepted today: days that are not whole, or run backwards. */
  short('advance-accepted-today-fractional-days', invested(), 2.5),
  short('advance-accepted-today-negative-days', invested().advance(10), -3),
];
