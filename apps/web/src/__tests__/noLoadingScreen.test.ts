/**
 * NO-SCRIPT-1 (source half) · No loading screen stands above a page (register 5.1169, robustness row R-15).
 *
 * A `loading.tsx` wraps every page below it: the server then sends the spinner first and the text hidden behind it, so
 * nobody can read the page without scripts and an unknown address answers 200. A part that waits for something slow
 * gets its own `Suspense` inside the page. The browser half is `tests/e2e/noScripts.spec.ts`.
 */
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = execSync('git ls-files -co --exclude-standard src/app', {
  cwd: join(__dirname, '../..'),
  encoding: 'utf8',
}).split('\n');

describe('NO-SCRIPT-1: no loading screen above the pages', () => {
  it('should see the pages (a non-vacuity floor)', () => {
    expect(files.filter((f) => /\/page\.tsx$/.test(f)).length).toBeGreaterThan(25);
  });

  it('should have no loading file under src/app', () => {
    expect(files.filter((f) => /\/loading\.[jt]sx?$/.test(f))).toEqual([]);
  });
});
