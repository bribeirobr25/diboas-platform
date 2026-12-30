/**
 * The approved texts of the Learn start page and its areas (docs #412), pinned per language: a swapped, lost,
 * untranslated or edited text changes a fingerprint. The words the search knows are not here; `questions.ts` guards them.
 * When a text changes ON PURPOSE (approved), update the line this test prints. 2026-12-30: the counts eleven and four,
 * and the cards of talks C and D (docs #482, plan L30 v3, BAR's approval 8224555977). 2026-12-31: calculator 12's
 * line (plan L29 B2, BAR's overnight delegation, docs #515 8234930320; AI-assisted wording, not a native pass).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = join(__dirname, '../../../../../../packages/i18n/translations');
const NOT_SHOWN = ['words', 'kindWords', 'smallWords'];

const flat = (node: unknown, path = ''): string[] =>
  node !== null && typeof node === 'object'
    ? Object.entries(node).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k))
    : [`${path}=${String(node)}`];

it.each([
  ['en', '9088c0c1b4475ada', '85f4dbbdfd5c674b'],
  ['pt-BR', 'b3ece06dfc58bd08', 'e2fc8b53d7890e00'],
  ['es', 'c10f33d65dd51077', 'e7a1e31063c07c28'],
  ['de', 'dbde5daa585b7974', 'b08d4a773f5fc31b'],
])('should say what was approved in %s', (locale, library, learn) => {
  const print = (ns: string) => {
    const texts = Object.entries(
      JSON.parse(readFileSync(join(ROOT, locale, `${ns}.json`), 'utf8'))
    );
    return createHash('sha256')
      .update(
        flat(Object.fromEntries(texts.filter(([k]) => !NOT_SHOWN.includes(k))))
          .sort()
          .join('\n')
      )
      .digest('hex')
      .slice(0, 16);
  };
  expect([print('learn-library'), print('learn')]).toEqual([library, learn]);
});
