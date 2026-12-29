/**
 * The two ledgers of the retired share-count route (plan MP-12) are history: nothing writes them, and
 * they are kept byte for byte. Outside the weekly blocking directories: it is about the repository,
 * never about this week's data.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARED_DIR } from '../../../../scripts/market-refresh/lib/paths.mjs';

describe('the retired ETF share-count ledgers', () => {
  it.each([
    ['etf-shares-weekly.jsonl', '00461a9620bd342a9fe34cc4afd9d8d998f03e8a2347e69141b03f4e53d35545'],
    [
      'etf-snapshot-attempts.jsonl',
      '241bfbf97e397b5ba09e014e255f04f43b8cb0c242c2c8c2e876ed6f6303142a',
    ],
  ])('should keep %s exactly as the last run left it', (file, sha256) => {
    const bytes = fs.readFileSync(path.join(SHARED_DIR, file));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256);
  });
});
