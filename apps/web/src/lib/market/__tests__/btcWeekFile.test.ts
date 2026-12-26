/**
 * BTC-WEEK-1 · the committed weekly price is valid, and no later than the edition beside it
 * (docs #368, PR W). It is here, not in `market-data/__tests__`, because the weekly run blocks on
 * that folder, and Bitcoin's weekly price may never stop the run.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BTC_WEEK_PATH, assertBtcWeek } from '../../../../scripts/market-refresh/lib/btc-week.mjs';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

describe('BTC-WEEK-1: the committed file', () => {
  it('should be valid, and belong to a week no later than the edition', () => {
    const record = read(BTC_WEEK_PATH);
    expect(() => assertBtcWeek(record)).not.toThrow();
    const { computed_at } = read(join(dirname(BTC_WEEK_PATH), 'computed.json'));
    expect(Date.parse(record.to.date)).toBeLessThan(Date.parse(computed_at));
  });
});
