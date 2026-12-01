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
const apy = (protocolId: ProtocolId): ProtocolApyHistory => ({
  protocolId,
  points: Array.from({ length: 60 }, (_, i) => ({ date: day(i), apyPercent: 5 })),
  stamp: STAMP_OF,
});
const price = (protocolId: ProtocolId): ProtocolPriceHistory => ({
  protocolId,
  points: Array.from({ length: 60 }, (_, i) => ({ date: day(i), priceUsd: 1 + i / 100 })),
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

  it('should stamp each event from the state as it is then, not from the day read first', () => {
    const { ctx } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    expect(machine(20, ctx).append!.map((e) => e.simDay)).toEqual([1, 2]);
  });

  it('should decide exactly one thing: the events, no note, no effect and no result', () => {
    const { ctx } = recordingContext([...START, enter('p1', 'safeHarbor')]);
    const decision = machine(20, ctx);
    expect(Object.keys(decision).sort()).toEqual(['append', 'effects', 'outcome', 'result']);
    expect(decision.outcome).toEqual({ kind: 'emitted' });
    expect(decision.effects).toEqual([]);
    expect(decision.result).toBeUndefined();
    expect(new Set(decision.append!.map((e) => e.correlationId))).toEqual(new Set(['id-1']));
  });

  it('should pin the epoch on the first machine advance and never again', () => {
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
