/**
 * S1a PR-3a · the `advanceTime` adapter (plan P12b B5): it splits the caller's arguments into intent
 * and environment, hands the decision it got to `applyDecision` once, and touches nothing else.
 * Planted in PR-3·0's trial move and passed by everything else: copies of the caller's arrays,
 * `applyDecision` bypassed, state read by the adapter first.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProtocolApyHistory, ProtocolPriceHistory } from '@diboas/defi';
import { advanceTime } from '../../journey';
import { NOTHING } from '../types';

const spies = vi.hoisted(() => ({
  log: [] as string[],
  decision: { result: undefined, outcome: { kind: 'emitted' }, append: [], effects: [] },
  decideAdvanceTime: vi.fn(),
  applyDecision: vi.fn(),
  context: {} as Record<string, unknown>,
}));
vi.mock('../advanceTime', () => ({ decideAdvanceTime: spies.decideAdvanceTime }));
vi.mock('../../applyDecision', () => ({ applyDecision: spies.applyDecision }));
vi.mock('../../browserContext', () => {
  const touched = (name: string) => () => {
    spies.log.push(name);
    return undefined;
  };
  Object.assign(spies.context, {
    readState: touched('readState'),
    newId: touched('newId'),
    clock: touched('clock'),
  });
  return { browserContext: spies.context };
});
vi.mock('../../core', () => {
  const touched = (name: string) => () => spies.log.push(`core.${name}`);
  return { getLedgerState: touched('getLedgerState'), appendAll: touched('appendAll') };
});

const histories: ProtocolApyHistory[] = [];
const prices: ProtocolPriceHistory[] = [];

const storage = (name: string) => ({
  setItem: () => spies.log.push(`${name}.setItem`),
  getItem: () => null,
  removeItem: () => spies.log.push(`${name}.removeItem`),
});

beforeEach(() => {
  spies.log.length = 0;
  vi.stubGlobal('sessionStorage', storage('sessionStorage'));
  vi.stubGlobal('localStorage', storage('localStorage'));
  // A value of its own, so returning it would show: the command returns nothing.
  spies.applyDecision.mockReturnValue('what applyDecision returned');
  spies.decideAdvanceTime.mockReturnValue(spies.decision);
});

afterEach(() => vi.unstubAllGlobals());

/** The one decision call's arguments, after checking the decision went to `applyDecision` once. */
function decidedWith() {
  expect(spies.decideAdvanceTime).toHaveBeenCalledTimes(1);
  expect(spies.applyDecision).toHaveBeenCalledTimes(1);
  expect(spies.applyDecision.mock.calls[0]).toHaveLength(1);
  expect(spies.applyDecision.mock.calls[0]![0]).toBe(spies.decision);
  expect(spies.log, 'the adapter reads, draws and writes nothing itself').toEqual([]);
  const [intent, env, ctx] = spies.decideAdvanceTime.mock.calls[0]!;
  expect(ctx).toBe(spies.context);
  expect(env.histories, "the caller's own array").toBe(histories);
  expect(Object.isFrozen(histories), "the caller's array, left as it was").toBe(false);
  expect(Object.isFrozen(prices)).toBe(false);
  return { intent, env };
}

describe('S1a PR-3a · the advanceTime adapter', () => {
  it('should take the days as intent when the machine is advanced', () => {
    expect(advanceTime(30, histories, 'machine', prices)).toBeUndefined();
    const { intent, env } = decidedWith();
    expect(intent).toStrictEqual({ days: 30 });
    expect(env).toStrictEqual({ source: 'machine', histories, priceHistories: prices });
    expect(env.priceHistories).toBe(prices);
  });

  it('should take the days from the environment when time really passed', () => {
    advanceTime(3, histories, 'real', prices);
    const { intent, env } = decidedWith();
    expect(intent).toBe(NOTHING);
    expect(env).toStrictEqual({ source: 'real', days: 3, histories, priceHistories: prices });
    expect(env.priceHistories).toBe(prices);
  });

  it('should advance the machine with no price histories when only the days are given', () => {
    advanceTime(30, histories);
    const { intent, env } = decidedWith();
    expect(intent).toStrictEqual({ days: 30 });
    expect(env).toStrictEqual({ source: 'machine', histories, priceHistories: [] });
  });

  it('should pass null price histories on as they are when a caller gives them', () => {
    advanceTime(30, histories, 'machine', null as never);
    const { env } = decidedWith();
    expect(env.priceHistories).toBeNull();
  });

  it('should keep an unknown source as it is when a caller gives one', () => {
    advanceTime(30, histories, 'other' as never, prices);
    const { intent, env } = decidedWith();
    expect(intent).toStrictEqual({ days: 30 });
    expect(env.source).toBe('other');
  });
});
