import type { LedgerEvent } from '@diboas/banking';
import { describe, expect, it } from 'vitest';
import { applyDecision } from '@/lib/ledger/applyDecision';
import { getLedgerState } from '@/lib/ledger/core';
import type { Decision, Effect } from '@/lib/ledger/decide/types';

/**
 * S1a PR-2 · the adapter's one writer refuses an effect it does not know (plan P12 D6). The
 * `never` check makes a new effect type a compile error; this pins the runtime half, so an effect
 * smuggled past the types (a cast, stale data from a server) fails loudly instead of being dropped.
 */
describe('applyDecision · an unknown effect', () => {
  it('should throw rather than drop the effect when its type is not handled', () => {
    const decision: Decision<number> = {
      result: 1,
      outcome: { kind: 'emitted' },
      append: null,
      effects: [{ type: 'SomethingNew' } as unknown as Effect],
    };
    expect(() => applyDecision(decision)).toThrow(/Unhandled ledger effect/);
  });

  it('should return the result and touch nothing when a decision has no events and no effects', () => {
    const decision: Decision<string> = {
      result: 'r',
      outcome: { kind: 'emitted' },
      append: null,
      effects: [],
    };
    expect(applyDecision(decision)).toBe('r');
  });
});

describe('applyDecision · what it writes (S1a PR-3a)', () => {
  it('should run every effect in order when a decision has more than one', () => {
    const decision: Decision<void> = {
      result: undefined,
      outcome: { kind: 'emitted' },
      append: null,
      effects: [
        { type: 'ProposalDeclined', weekSet: [1] },
        { type: 'SomethingNew' } as unknown as Effect,
      ],
    };
    // The second effect is unknown, so it throws only if the first did not end the run.
    expect(() => applyDecision(decision)).toThrow(/Unhandled ledger effect/);
  });

  it("should append the decision's own event objects when there are events", () => {
    const event = {
      eventId: 'apply-own-object',
      simDay: 0,
      recordedAt: '2026-07-24T00:00:00.000Z',
      correlationId: 'c',
      type: 'PlayMoneyGranted',
      amount: '1.00',
      currency: 'USD',
      mode: 'b2c',
    } as LedgerEvent;
    applyDecision({
      result: undefined,
      outcome: { kind: 'emitted' },
      append: [event],
      effects: [],
    });
    expect(getLedgerState().events.at(-1)).toBe(event);
  });
});
