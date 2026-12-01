import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLedgerState } from '@/lib/ledger/core';
import { browserContext } from '@/lib/ledger/browserContext';
import { generateId } from '@/lib/ids';

/**
 * S1a (plan P12 D3) · the browser's context is today's reader, id generator and clock, the functions
 * themselves: a wrapper that shortened an id or held the clock back passed every other test (PR-3a's
 * mutation review; the characterization mocks use short ids and a clock that only advances).
 */
describe('browserContext', () => {
  afterEach(() => vi.useRealTimers());

  it('should read state and draw ids with the same functions when a decision asks', () => {
    expect(browserContext.readState).toBe(getLedgerState);
    expect(browserContext.newId).toBe(generateId);
  });

  it('should read the clock as it is when it goes backwards', () => {
    vi.useFakeTimers();
    for (const instant of ['2026-12-01T10:00:00.123Z', '2026-12-01T09:00:00.456Z']) {
      vi.setSystemTime(new Date(instant));
      expect(browserContext.clock()).toBe(instant);
    }
  });
});
