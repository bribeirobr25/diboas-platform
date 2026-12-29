/**
 * WITHDRAW-1 (placements) · every page that can show the cookie banner leads to the control that
 * reopens it (market clean-up W-D1, D6 + F2; spec §3.8; P19 B3, DR-2026-12-16 answer 3).
 *
 * The founder moved "Cookie settings" out of the footer: the footer's "Cookies" link opens the
 * cookie policy, and the policy holds the button. So every `app/[locale]/(landing)/**\/page.tsx`
 * must reach, along its imports (static, `import()`, barrels), either `CookieSettingsButton`
 * itself or `MinimalFooter`, whose legal links must include `ROUTES.LEGAL.COOKIES`. The cookie
 * policy page must reach the button, and the policy content, the email-preferences and
 * delete-confirm pages and the landing error page import and render it by name. The footer must
 * not. Exempt by rule only: a redirect-only page, whose default export renders nothing but a link onward and
 * calls `redirect` or `permanentRedirect` (today `/share`). A page wrongly exempted fails.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { stripComments } from '@diboas/test-support';

const WEB = resolve(__dirname, '../..');
const SRC = join(WEB, 'src');
const CONTROL = join(SRC, 'components/CookieConsent/CookieSettingsButton.tsx');
const FOOTER = join(SRC, 'components/Layout/Footer/MinimalFooter.tsx');
const POLICY_PAGE = join(SRC, 'app/[locale]/(landing)/legal/cookies/page.tsx');

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec);
  else return null;
  for (const candidate of [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

/** Each file's imports, read once (a walk per test timed out under coverage). */
const importCache = new Map<string, string[]>();
const importsOf = (file: string): string[] => {
  const known = importCache.get(file);
  if (known) return known;
  const text = stripComments(readFileSync(file, 'utf8'), file);
  const found = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map((m) => resolveImport(file, m[1]))
    .filter((f): f is string => f !== null);
  importCache.set(file, found);
  return found;
};

/** Every file a start file reaches along its imports, read once per start. */
const reachCache = new Map<string, Set<string>>();
function reachable(start: string): Set<string> {
  const known = reachCache.get(start);
  if (known) return known;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    for (const next of importsOf(file)) if (!seen.has(next)) (seen.add(next), queue.push(next));
  }
  reachCache.set(start, seen);
  return seen;
}

/** The control itself, or the footer whose "Cookies" link opens the policy that holds it. */
const leadsToControl = (page: string): boolean =>
  reachable(page).has(CONTROL) || reachable(page).has(FOOTER);

/** `/share`: the redirect waits inside a `Suspense`, so the answer is 200 with its card (NO-SCRIPT-1). */
const ONWARD_ONLY = new Set(['Suspense', 'LocaleLink', 'ToHome']);

/** A page that only redirects: its default export renders nothing but the redirect and, for a moment, a link onward. */
function isRedirectOnly(file: string): boolean {
  const text = stripComments(readFileSync(file, 'utf8'), file);
  const body = text.slice(text.indexOf('export default'));
  return (
    /\b(?:permanentRedirect|redirect)\(/.test(body) &&
    [...body.matchAll(/<([A-Za-z]+)/g)].every(([, tag]) => ONWARD_ONLY.has(tag))
  );
}

const pages = execSync('git ls-files src/app', { cwd: WEB, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f.includes('(landing)') && /\/page\.tsx$/.test(f))
  .map((f) => join(WEB, f));

describe('WITHDRAW-1: every page with the banner leads to "Cookie settings"', () => {
  beforeAll(() => {
    for (const page of pages) reachable(page);
  }, 120_000);

  it('should find the landing pages (a non-vacuity floor)', () => {
    expect(pages.length).toBeGreaterThanOrEqual(25);
  });

  it.each(pages.map((p) => [p.slice(WEB.length + 1), p]))(
    'should lead to the control from %s, unless it only redirects',
    (_name, page) => {
      expect(leadsToControl(page) || isRedirectOnly(page)).toBe(true);
    }
  );

  it('should exempt only redirect-only pages, and today exactly /share', () => {
    const exempt = pages.filter((p) => !leadsToControl(p)).map((p) => p.slice(WEB.length + 1));
    expect(exempt).toEqual(['src/app/[locale]/(landing)/share/page.tsx']);
    for (const page of pages.filter((p) => !leadsToControl(p)))
      expect(isRedirectOnly(page)).toBe(true);
  });

  it('should hold the control on the cookie policy page the footer links to', () => {
    expect(pages).toContain(POLICY_PAGE);
    expect(reachable(POLICY_PAGE).has(CONTROL)).toBe(true);
  });

  it('should keep the Cookies link to the policy in the footer source (rendered: siteFooter.spec)', () => {
    const text = stripComments(readFileSync(FOOTER, 'utf8'), FOOTER);
    const legal = text.slice(text.indexOf('const LEGAL_LINKS'), text.indexOf('] as const;'));
    expect(legal).toMatch(/id: 'cookies',[^}]*href: ROUTES\.LEGAL\.COOKIES,/);
    expect(text).toMatch(/\{LEGAL_LINKS\.map\(/);
  });

  it('should keep the control out of the footer (DR-2026-12-16 answer 3)', () => {
    const text = stripComments(readFileSync(FOOTER, 'utf8'), FOOTER);
    expect(text).not.toMatch(/CookieSettingsButton/);
  });

  it.each([
    'src/components/Legal/CookiePolicyContent.tsx',
    'src/app/[locale]/(landing)/email-preferences/page.tsx',
    'src/app/[locale]/(landing)/delete-confirm/page.tsx',
    'src/app/[locale]/(landing)/error.tsx',
  ])('should import and render the control by name in %s', (file) => {
    const text = stripComments(readFileSync(join(WEB, file), 'utf8'), file);
    expect(text).toMatch(
      /import \{ CookieSettingsButton \} from '@\/components\/CookieConsent\/CookieSettingsButton';/
    );
    expect(text).toMatch(/<CookieSettingsButton\b/);
  });

  it('should keep the control out of every barrel', () => {
    const barrels = execSync('git ls-files "src/components/**/index.ts"', {
      cwd: WEB,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean);
    for (const barrel of barrels)
      expect(readFileSync(join(WEB, barrel), 'utf8'), barrel).not.toMatch(/CookieSettingsButton/);
  });
});
