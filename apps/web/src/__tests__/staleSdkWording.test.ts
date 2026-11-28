/**
 * C2-S G1 (`5.189`, `5.471`, `5.191`): the stale "analytics SDK swap" wording stays gone.
 *
 * No diBoaS Analytics product, SDK or serving layer will be built
 * (`DR-2026-11-11-market-cleanup-decisions` item 13), yet comments kept promising a "swap"
 * to it, calling the fetchers its "seam", keeping props "for doc-09 SDK API compatibility"
 * and saying the types "mirror" its package. The sweep corrected them; this guard fails if
 * any such CLAIM returns. It matches assertive forms only: a corrective mention ("the
 * \"swap seam\" … no longer apply") stays allowed.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = join(__dirname, '../../../..');
const ROOTS = ['apps/web/src', 'apps/web/scripts', 'docs/tech', 'CLAUDE.md'];
const SELF = 'apps/web/src/__tests__/staleSdkWording.test.ts';

/** Claims, not mentions. */
const STALE = [
  /\bis the swap seam\b/i,
  /\bthe swap seam is\b/i,
  /\biteration[- ]5 swap\b/i,
  /\bdoc-09 SDK\b/i,
  /\bSDK API compat/i,
  /\bwhen the real SDK ships\b/i,
  /\bwhen `?@analytics-platform\/client`? ships\b/i,
  /\bmirrors (the future )?`?@analytics-platform/i,
  /\bmirrors diboas-analytics\b/i,
];

const files = (root: string): string[] => {
  const full = join(REPO, root);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name.startsWith('.')) return [];
    const p = join(full, e.name);
    if (e.isDirectory()) return files(relative(REPO, p));
    return /\.(ts|tsx|mjs|js|md)$/.test(e.name) ? [p] : [];
  });
};

describe('C2-S G1: no claim of an analytics SDK swap returns', () => {
  it('should find none in code, scripts, the tracked tech docs or CLAUDE.md', () => {
    const hits: string[] = [];
    for (const file of ROOTS.flatMap(files)) {
      const rel = relative(REPO, file);
      if (rel === SELF) continue;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (STALE.some((re) => re.test(line))) hits.push(`${rel}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
