/**
 * C2-S G1 (`5.189`, `5.471`, `5.191`): the stale "analytics SDK swap" wording stays gone.
 *
 * No diBoaS Analytics product, SDK or serving layer is planned (the founder: none "for now",
 * `DR-2026-11-11-market-cleanup-decisions` item 13), yet comments kept promising a "swap" to it
 * ("iteration 5", "the real SDK ships"), calling the fetchers its "seam", keeping props "for
 * SDK compatibility" and saying files "mirror" its text. The sweep corrected them; this guard
 * fails if any such CLAIM returns.
 *
 * How it reads (G1 audit):
 *   - RAW text, not comment-stripped (a declared exception to `5.623`): the claims live in
 *     comments, Markdown and JSON `_comment` fields.
 *   - Each file is normalised first: line-leading comment markers (`*`, `//`, `#`, `>`) are
 *     dropped and all whitespace collapses to one space, so a claim split across lines is seen.
 *   - A phrase directly after a quote mark is a MENTION, not a claim ("the \"swap seam\" … no
 *     longer apply"), and a path to `iter5-sdk-migration-map.md` names a file. Nothing else is
 *     excused by context.
 *   - Roots: the web app (with `data/`, `.storybook`, `middleware.ts`), root `scripts/`,
 *     `docs/tech`, `docs/integrations`, `.github`, `CLAUDE.md`, `AGENTS.md`, `README.md`. Not
 *     `packages/` or `apps/sandbox`: there "swap seam" names the Practice app's own provider
 *     interfaces, a different and true concept.
 *
 * KNOWN_LEFTOVERS are claims G1 may not edit: four in two GATE-BOUND test files (beyond G1's two
 * declared exceptions) and one in the live data path (`data/market`, which merges only inside
 * the data-path window; owner G6a, `5.178`). The list can only shrink: an entry whose phrase is
 * gone fails until the entry is removed.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = join(__dirname, '../../../..');
const ROOTS = [
  'apps/web',
  'scripts',
  'docs/tech',
  'docs/integrations',
  '.github',
  'CLAUDE.md',
  'AGENTS.md',
  'README.md',
];
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'storybook-static',
  'coverage',
  'dist',
  '.turbo',
  'test-results',
  'playwright-report',
]);
const KEEP_DOT_DIRS = new Set(['.github', '.storybook']);
const SELF = 'apps/web/src/__tests__/staleSdkWording.test.ts';

/** Claim forms. Matched case-insensitively on normalised text. */
const STALE: readonly RegExp[] = [
  /swap[- ]?seam/,
  /\biter(?:ation)?[\s\-–—]?5\b/,
  /\breal (?:analytics )?(?:SDK|API) (?:ships|lands|replaces|will|computes)/,
  /@analytics-platform\/client/,
  /\bSDK compat(?:ibility)?\b/,
  /\bmirrors\b.{0,40}diboas[- ]analytics/,
  /\bdiboas-analytics (?:API|service)\b/,
  /\bswap note\b/,
  /\bSDK swap\b/,
];
const CLAIM = new RegExp(STALE.map((re) => `(?:${re.source})`).join('|'), 'gi');
const QUOTES = new Set(['"', '“', '`', "'"]);

const KNOWN_LEFTOVERS: ReadonlyArray<readonly [file: string, phrase: string]> = [
  [
    'apps/web/src/lib/market-data/__tests__/methodologyAttestation.test.ts',
    'the external diboas-analytics service will one day return',
  ],
  ['apps/web/src/lib/market-data/__tests__/methodologyAttestation.test.ts', 'over the swap seam'],
  [
    'apps/web/src/lib/market-data/__tests__/methodologyAttestation.test.ts',
    'the swap seam promises',
  ],
  ['apps/web/src/lib/analytics-sdk/__tests__/fixtures.test.ts', 'Iteration 5 deletes this file'],
  [
    'apps/web/data/market/shared/product-disclaimer.json',
    'mirrors the language on diboas-analytics',
  ],
];

const files = (root: string): string[] => {
  const full = join(REPO, root);
  let stat;
  try {
    stat = statSync(full);
  } catch {
    return [];
  }
  if (stat.isFile()) return [full];
  return readdirSync(full, { withFileTypes: true }).flatMap((e) => {
    if (SKIP_DIRS.has(e.name)) return [];
    if (e.name.startsWith('.') && !KEEP_DOT_DIRS.has(e.name)) return [];
    const p = join(full, e.name);
    if (e.isDirectory()) return files(relative(REPO, p));
    return /\.(ts|tsx|mjs|js|cjs|md|json|ya?ml)$/.test(e.name) ? [p] : [];
  });
};

/** Comment markers dropped at line starts, whitespace collapsed: a split claim reads as one. */
export const normalise = (text: string) =>
  text.replace(/^[ \t]*(?:\*|\/\/|#|>)+[ \t]?/gm, '').replace(/\s+/g, ' ');

/** Every claim in a text, as short excerpts; quoted mentions and the map's path excluded. */
export const claimsIn = (text: string): string[] => {
  const t = normalise(text);
  const out: string[] = [];
  for (const m of t.matchAll(CLAIM)) {
    const at = m.index ?? 0;
    if (at > 0 && QUOTES.has(t[at - 1])) continue;
    if (/^iter5-sdk-migration-map/i.test(t.slice(at, at + 25))) continue;
    out.push(t.slice(Math.max(0, at - 40), at + m[0].length + 20));
  }
  return out;
};

describe('C2-S G1: no claim of an analytics SDK swap returns', () => {
  it('should find none outside the known leftovers', () => {
    const hits: string[] = [];
    for (const file of ROOTS.flatMap(files)) {
      const rel = relative(REPO, file);
      if (rel === SELF) continue;
      const known = KNOWN_LEFTOVERS.filter(([f]) => f === rel).map(([, p]) => p.toLowerCase());
      for (const excerpt of claimsIn(readFileSync(file, 'utf8'))) {
        if (known.some((p) => excerpt.toLowerCase().includes(p))) continue;
        hits.push(`${rel}: …${excerpt}…`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('should list only leftovers that still exist (the list only shrinks)', () => {
    const gone = KNOWN_LEFTOVERS.filter(
      ([f, p]) => !normalise(readFileSync(join(REPO, f), 'utf8')).includes(p)
    );
    expect(gone, 'fixed: remove these entries').toEqual([]);
  });

  // The detector itself, both directions (G1 audit's rephrasings and false positives).
  it.each([
    'the swap-seam is the six fetchers',
    'this module is deleted at iteration–5 swap',
    'iteration5 swap replaces it',
    'when the iter-5 SDK swap lands',
    'the real SDK will replace this',
    '@analytics-platform/client replaces the mock',
    'kept for SDK compatibility',
    'mirrors the diBoaS-Analytics methodology',
    '// the swap\n// seam is here',
    '{ "_comment": "iteration 5 deletes when real API ships" }',
  ])('should catch the claim %j', (text) => {
    expect(claimsIn(text)).not.toEqual([]);
  });

  it.each([
    'so the "swap seam" and its contract deltas no longer apply',
    'see `docs/tech/iter5-sdk-migration-map.md` for the field map',
    'the Sentry tests run the shapes the real SDK produces',
    'no analytics SDK is planned (DR item 13)',
  ])('should let the mention %j through', (text) => {
    expect(claimsIn(text)).toEqual([]);
  });
});
