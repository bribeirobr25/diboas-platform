/**
 * NO-SCRIPT-1 (source half) · No loading screen stands above a page (register 5.1169, robustness row R-15).
 *
 * A `loading.tsx` wraps every page below it: the server then sends the spinner first and the text hidden behind it, so
 * nobody can read the page without scripts and an unknown address answers 200. A part that waits for something slow
 * gets its own `Suspense` inside the page. The browser half is `tests/e2e/noScripts.spec.ts`.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../..');
const list = (what: string) =>
  execSync(`git ls-files -co --exclude-standard ${what}`, { cwd: WEB, encoding: 'utf8' }).split(
    '\n'
  );
const files = list('src/app');

describe('NO-SCRIPT-1: no loading screen above the pages', () => {
  it('should see the pages (a non-vacuity floor)', () => {
    expect(files.filter((f) => /\/page\.tsx$/.test(f)).length).toBeGreaterThan(25);
  });

  it('should have no loading file under src/app', () => {
    expect(files.filter((f) => /\/loading\.[jt]sx?$/.test(f))).toEqual([]);
  });
});

describe('NO-SCRIPT-1: a form sent before its scripts are ready', () => {
  const forms = list("'src/**/*.tsx'")
    .filter((f) => f && !/__tests__|\.stories\.|\.test\./.test(f))
    .flatMap((f) =>
      [...stripComments(readFileSync(join(WEB, f), 'utf8'), f).matchAll(/<form\s[\s\S]*?>\s/g)].map(
        ([tag]) => [f, tag] as const
      )
    );

  it('should see the forms (a non-vacuity floor)', () => {
    expect(forms.length).toBeGreaterThanOrEqual(2);
  });

  it.each(forms)('should never put the email in the address: %s', (_file, tag) => {
    expect(tag).toContain('method="post"');
    expect(tag).toContain('needs-scripts');
  });
});
