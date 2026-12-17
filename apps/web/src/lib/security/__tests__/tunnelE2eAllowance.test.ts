/**
 * TUNNEL-OPEN-1 · no browser test may excuse a Sentry relay 429 (P15 B1c).
 *
 * Until B1c the relay refused every envelope when the run had no Upstash (it failed closed in
 * production mode), so two e2e specs excused its 429. It now answers from its own memory window
 * and never refuses for want of a store: a 429 from `/api/monitoring` in a test is a fault. This
 * scan keeps the excuse from coming back. It reads the code (comments stripped), so a comment
 * that names the relay is allowed.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripComments } from '@diboas/test-support';

const E2E = resolve(__dirname, '../../../../../../tests/e2e');

function specFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return specFiles(path);
    return /\.(ts|tsx|mjs|js)$/.test(name) ? [path] : [];
  });
}

/** Code that names the relay (its path, or any `monitoring` path segment) and a 429 excuses it. */
export function excusesRelay429(code: string): boolean {
  return /\/monitoring\b|['"`]monitoring['"`]/.test(code) && /\b429\b|Too Many Requests/.test(code);
}

describe('TUNNEL-OPEN-1 · no e2e excuse for a relay 429', () => {
  const files = specFiles(E2E);

  it('should read the e2e specs (the scan is not blind)', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('should find no spec that excuses a 429 from /api/monitoring', () => {
    const offenders = files.filter((file) =>
      excusesRelay429(stripComments(readFileSync(file, 'utf8'), file))
    );
    expect(offenders).toEqual([]);
  });

  it.each([
    [
      'the excuse that was removed',
      "if (/status of 429 \\(Too Many Requests\\)/.test(t) && url.pathname === '/api/monitoring') return;",
      true,
    ],
    [
      'the status text alone, with the relay',
      "t.includes('Too Many Requests') && p === '/api/monitoring'",
      true,
    ],
    [
      'the relay named by its last segment (audit 1)',
      "if (r.status() === 429 && r.url().endsWith('/monitoring')) return;",
      true,
    ],
    ['the relay built from parts', "r.status() === 429 && r.url().includes('monitoring')", true],
    ['a 429 on another route', "if (/429/.test(t) && p === '/api/waitlist') return;", false],
    ['the relay named without a 429', "expect(p).not.toBe('/api/monitoring');", false],
  ])('should judge %s', (_label, code, expected) => {
    expect(excusesRelay429(code)).toBe(expected);
  });

  it('should ignore a comment that names the relay and a 429', () => {
    const code =
      '// the relay (/api/monitoring) no longer answers 429 for want of a store\nconst x = 1;';
    expect(excusesRelay429(stripComments(code, 'x.ts'))).toBe(false);
  });
});
