/**
 * S1a PR-3a · `decideAdvanceTime` (row 9), called directly with a recording `ctx` (plan P12b B5).
 *
 * The characterization suite pins what the command appends. It cannot see what PR-3·0's trial move
 * planted and passed: state read twice, a stamp built from the captured day, an added note, a result
 * that is not `undefined`. Those are here; what the adapter must pass on is in
 * `advanceTimeAdapter.test.ts`.
 */
import { project, type LedgerEvent, type LedgerState } from '@diboas/banking';
import {
  PROTOCOL_RETURN_MODEL,
  STRATEGY_CATALOG,
  type ProtocolApyHistory,
  type ProtocolId,
  type ProtocolPriceHistory,
} from '@diboas/defi';
import { beforeAll, describe, expect, it } from 'vitest';
import { decideAdvanceTime } from '../advanceTime';
import { stamp } from '../stamp';
import { NOTHING, type DecisionContext } from '../types';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}
/* A decision that changed the catalogue or the return model would throw here: the surface test
   cannot see an entry passed through an alias, or what `getStrategy` returns (P12b B4's limit). */
beforeAll(() => {
  deepFreeze(PROTOCOL_RETURN_MODEL);
  deepFreeze(STRATEGY_CATALOG);
});

const STAMP_OF = {
  source: 'fixture',
  origin: 'MODELLED',
  asOf: '2026-12-31',
  observedAt: null,
  fallbackUsed: false,
  fixtureVersion: 'unit',
} as const;
const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const apy = (protocolId: ProtocolId, from = 0, apyPercent = 5, days = 60): ProtocolApyHistory => ({
  protocolId,
  points: Array.from({ length: days }, (_, i) => ({ date: day(from + i), apyPercent })),
  stamp: STAMP_OF,
});
const price = (protocolId: ProtocolId, from = 0): ProtocolPriceHistory => ({
  protocolId,
  points: Array.from({ length: 60 }, (_, i) => ({ date: day(from + i), priceUsd: 1 + i / 100 })),
  stamp: STAMP_OF,
});
const evidence = () =>
  deepFreeze({
    histories: [apy('skySsr'), apy('aaveV3'), apy('compoundV3')],
    priceHistories: [price('sanctumInf')],
  });

let n = 0;
const ev = (type: string, body: object, simDay = 0): LedgerEvent =>
  ({
    eventId: `u-${++n}`,
    simDay,
    recordedAt: '2026-07-24T00:00:00.000Z',
    correlationId: `uc-${n}`,
    type,
    ...body,
  }) as LedgerEvent;
const enter = (positionId: string, strategyId: string) =>
  ev('StrategyEntered', {
    goalId: 'g1',
    positionId,
    strategyId,
    amount: '100.00',
    schemaVersion: 2,
    modeledNetworkFee: '0.50',
  });
const START = [
  ev('PlayMoneyGranted', { amount: '10000.00', currency: 'USD', mode: 'b2c' }),
  ev('GoalCreated', {
    goalId: 'g1',
    name: 'A',
    icon: 'x',
    targetAmount: '3000.00',
    horizonMonths: 12,
  }),
  ev('GoalFunded', { goalId: 'g1', amount: '1000.00' }),
];
/** Two schedules, so an in-place change to the frozen list throws too (one element never moves). */
const schedule = (positionId: string) =>
  ev('RecurringSet', { goalId: 'g1', positionId, monthlyAmount: '10.00', startSimDay: 0 });

/** State that gives a different day on every read, so a stamp from a captured day shows. */
function recordingContext(history: LedgerEvent[]) {
  const state: LedgerState = deepFreeze(structuredClone(project(history)));
  const calls: string[] = [];
  let id = 0;
  let reads = 0;
  const ctx: DecisionContext = {
    readState: () => {
      calls.push('state');
      return { ...state, simDay: state.simDay + reads++ };
    },
    newId: () => (calls.push('id'), `id-${++id}`),
    clock: () => (calls.push('clock'), '2026-11-24T00:00:00.000Z'),
  };
  return { ctx, calls };
}
/** One stamp: the id, then state, then the clock (D7). */
const STAMP = ['id', 'state', 'clock'];
const machine = (days: number, ctx: DecisionContext) =>
  decideAdvanceTime(deepFreeze({ days }), deepFreeze({ source: 'machine', ...evidence() }), ctx);

describe('S1a PR-3a · decideAdvanceTime', () => {
  it.each([
    ['no position', START, 1],
    ['one position', [...START, enter('p1', 'safeHarbor')], 2],
    ['two positions', [...START, enter('p1', 'safeHarbor'), enter('p2', 'stableGrowth')], 3],
    [
      'two schedules',
      [
        ...START,
        enter('p1', 'safeHarbor'),
        enter('p2', 'stableGrowth'),
        schedule('p1'),
        schedule('p2'),
      ],
      3,
    ],
    ['a strategy the catalogue does not know', [...START, enter('px', 'nope')], 1],
  ])(
    'should read the state once, draw the correlation id, then stamp each event, when there is %s',
    (_name, history, events) => {
      const { ctx, calls } = recordingContext(history);
      const decision = machine(20, ctx);
      expect(decision.append).toHaveLength(events);
      expect(calls).toEqual(['state', 'id', ...Array(events).fill(STAMP).flat()]);
    }
  );

  it('should keep the same order when a real settle is decided', () => {
    const { ctx, calls } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    const decision = decideAdvanceTime(
      NOTHING,
      deepFreeze({ source: 'real', days: 3, ...evidence() }),
      ctx
    );
    expect(decision.append!.map((e) => e.type)).toEqual(['AccrualApplied', 'TimeAdvanced']);
    expect(decision.append!.at(-1)).toMatchObject({ days: 3, source: 'real' });
    expect(decision.append!.at(-1)).not.toHaveProperty('replayEpoch');
    expect(calls).toEqual(['state', 'id', ...STAMP, ...STAMP]);
  });

  it('should keep the same order when a span is refused', () => {
    const { ctx, calls } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    const undated = deepFreeze({
      histories: [apy('skySsr'), apy('aaveV3'), apy('compoundV3')].map((h) => ({
        ...h,
        points: h.points.map((p) => ({ ...p, date: '' })),
      })),
      priceHistories: [],
    });
    const decision = decideAdvanceTime({ days: 20 }, { source: 'machine', ...undated }, ctx);
    expect(decision.append!.map((e) => e.type)).toEqual(['ReplaySpanRefused', 'TimeAdvanced']);
    expect(calls).toEqual(['state', 'id', ...STAMP, ...STAMP]);
  });

  it('should stamp each event from the state as it is then when several are decided', () => {
    const { ctx } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    expect(machine(20, ctx).append!.map((e) => e.simDay)).toEqual([1, 2]);
  });

  it('should decide the events and nothing else when time advances', () => {
    const { ctx } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    const decision = machine(20, ctx);
    expect(Object.keys(decision).sort()).toEqual(['append', 'effects', 'outcome', 'result']);
    expect(decision.outcome).toEqual({ kind: 'emitted' });
    expect(decision.effects).toEqual([]);
    expect(decision.result).toBeUndefined();
    expect(new Set(decision.append!.map((e) => e.correlationId))).toEqual(new Set(['id-1']));
  });

  it('should pin the epoch when the machine first advances, and never again', () => {
    const first = machine(20, recordingContext([...START, enter('p1', 'safeHarbor')]).ctx);
    expect(first.append!.at(-1)).toMatchObject({ type: 'TimeAdvanced', replayEpoch: '2026-01-02' });
    const pinned = [
      ...START,
      enter('p1', 'safeHarbor'),
      ev('TimeAdvanced', { days: 5, source: 'machine', replayEpoch: '2026-01-04' }),
    ];
    const second = machine(20, recordingContext(pinned).ctx);
    expect(second.append!.at(-1)).not.toHaveProperty('replayEpoch');
  });
});

/**
 * One test per mistake PR-3a's mutation review made that the whole ledger suite let through. The
 * recorded cases are the judge's and cannot change here (P12b B1), so these sit beside the decision.
 */
describe('S1a PR-3a · what the replay reads', () => {
  const lending = (apyPercent = 5) => [
    apy('skySsr', 0, apyPercent),
    apy('aaveV3', 0, apyPercent),
    apy('compoundV3', 0, apyPercent),
  ];
  const decide = (
    history: LedgerEvent[],
    days: number,
    histories: ProtocolApyHistory[],
    priceHistories: ProtocolPriceHistory[] = []
  ) =>
    decideAdvanceTime(
      { days },
      deepFreeze({ source: 'machine', histories, priceHistories }),
      recordingContext(history).ctx
    ).append!;
  const accruals = (events: LedgerEvent[]) =>
    events.filter(
      (e): e is Extract<LedgerEvent, { type: 'AccrualApplied' }> => e.type === 'AccrualApplied'
    );
  const growth = [...START, enter('p2', 'stableGrowth')];
  const harbor = [...START, enter('p1', 'safeHarbor')];

  it('should leave a market leg unavailable when it has no price, though an APY series exists for it', () => {
    const events = decide(growth, 20, [...lending(), apy('sanctumInf')]);
    expect(events.map((e) => e.type)).toEqual(['TimeAdvanced']);
  });

  it('should replay a lending leg as lending when a price series exists for it', () => {
    const [accrual] = accruals(decide(harbor, 20, lending(), [price('skySsr')]));
    expect(accrual!.legsReplayed!.map((l) => l.kind)).toEqual(['lending', 'lending', 'lending']);
  });

  it('should read the epoch from every series given when one belongs to no open position', () => {
    const events = decide(harbor, 20, [...lending(), apy('jito', 19)]);
    expect(events.at(-1)).toMatchObject({ replayEpoch: day(19) });
  });

  it('should read the epoch from every price series when a later one replaces it', () => {
    const events = decide(growth, 5, lending(), [price('sanctumInf', 19), price('sanctumInf')]);
    expect(events.at(-1)).toMatchObject({ replayEpoch: day(20) });
  });

  it('should replay a lending leg when its series holds one point', () => {
    const one = [apy('skySsr', 0, 5, 1), apy('aaveV3', 0, 5, 1), apy('compoundV3', 0, 5, 1)];
    expect(accruals(decide(harbor, 1, one))).toHaveLength(1);
  });

  it('should use each rate as it is when it is negative or has more than two decimals', () => {
    const large = [
      ...START.slice(0, 2),
      ev('GoalFunded', { goalId: 'g1', amount: '10000.00' }),
      ev('StrategyEntered', {
        goalId: 'g1',
        positionId: 'p1',
        strategyId: 'safeHarbor',
        amount: '10000.00',
        schemaVersion: 2,
        modeledNetworkFee: '0.50',
      }),
    ];
    const earned = (rate: number) =>
      accruals(decide(large, 50, lending(rate))).map((e) => e.earnings);
    // 10,000 at a yearly rate r for 30 days, then the new value for 20: v × ((1 + r)^(d/365) − 1).
    expect(earned(-3)).toEqual(['-25.00', '-16.63']);
    expect(earned(4.5678)).toEqual(['36.78', '24.59']);
    expect(earned(4.5678)).not.toEqual(earned(4.57));
  });

  it('should start each position where it stopped accruing when the clock was turned back', () => {
    const turnedBack = [
      ...harbor,
      ev('AccrualApplied', {
        positionId: 'p1',
        fromSimDay: 0,
        toSimDay: 10,
        earnings: '1.00',
        apySource: 'fixture',
      }),
      ev('TimeAdvanced', { days: 10, source: 'machine', replayEpoch: day(0) }),
      ev('TimeAdvanced', { days: -3, source: 'machine' }),
    ];
    const [accrual] = accruals(decide(turnedBack, 20, lending()));
    expect([accrual!.fromSimDay, accrual!.toSimDay]).toEqual([10, 27]);
  });

  it('should refuse the span when the points carry no date at all', () => {
    const bare = lending().map((h) => ({
      ...h,
      points: h.points.map(({ apyPercent }) => ({ apyPercent })),
    })) as unknown as ProtocolApyHistory[];
    expect(decide(harbor, 20, bare).map((e) => e.type)).toEqual([
      'ReplaySpanRefused',
      'TimeAdvanced',
    ]);
  });

  it('should throw when the epoch is not a date', () => {
    const odd = lending().map((h) => ({
      ...h,
      points: h.points.map((p, i) => ({ ...p, date: `not-a-date-${i}` })),
    }));
    expect(() => decide(harbor, 20, odd)).toThrow(RangeError);
  });

  it('should read the state and draw nothing when a series list is not a list', () => {
    const { ctx, calls } = recordingContext(harbor);
    expect(() =>
      decideAdvanceTime(
        { days: 1 },
        { source: 'machine', histories: lending(), priceHistories: 'x' as never },
        ctx
      )
    ).toThrow(TypeError);
    expect(calls).toEqual(['state']);
  });

  it('should keep a whole, fractional or long number of days when time advances', () => {
    for (const days of [2.5, 731]) {
      const events = decide(harbor, days, lending());
      expect(events.at(-1)).toMatchObject({ type: 'TimeAdvanced', days });
      expect(events.at(-2)).toMatchObject({ positionId: 'p1', toSimDay: days });
    }
    const real = decideAdvanceTime(
      NOTHING,
      { source: 'real', days: 1.5, histories: lending(), priceHistories: [] },
      recordingContext(START).ctx
    );
    expect(real.append!.at(-1)).toMatchObject({ days: 1.5, source: 'real' });
  });

  it("should leave the caller's series as they were when it has decided", () => {
    const histories = lending();
    const priceHistories = [price('sanctumInf')];
    decideAdvanceTime(
      { days: 5 },
      { source: 'machine', histories, priceHistories },
      recordingContext(growth).ctx
    );
    for (const list of [histories, priceHistories, histories[0]!.points])
      expect(Object.isFrozen(list)).toBe(false);
  });

  it('should stamp the day as it is when it is fractional or negative', () => {
    for (const simDay of [2.5, -3]) {
      const ctx: DecisionContext = {
        readState: () => ({ simDay }) as LedgerState,
        newId: () => 'an-id-much-longer-than-twenty-characters',
        clock: () => 'now',
      };
      expect(stamp('c', ctx)).toStrictEqual({
        eventId: 'an-id-much-longer-than-twenty-characters',
        simDay,
        recordedAt: 'now',
        correlationId: 'c',
      });
    }
  });
});
