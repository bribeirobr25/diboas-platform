/**
 * The approved texts of the Learn start page and its areas (docs #412), pinned per language: a swapped, lost,
 * untranslated or edited text changes a fingerprint. The words the search knows are not here; `questions.ts` guards them.
 * When a text changes ON PURPOSE (approved), update the line this test prints.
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
  ['en', 'af4a1466242d26c8', '5c121eecaa66f2c8'],
  ['pt-BR', 'e7d3eda97a0ba0fa', '80eabb48e55b4a1b'],
  ['es', 'ccf996a722f59ad6', 'dd6891d215abb47b'],
  ['de', '815e48d9ef647ea4', '8524e90e7022f065'],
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
