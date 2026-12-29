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
  ['en', 'fa405010f242667e', 'd3959566a0d4fa6f'],
  ['pt-BR', '849b4c178f0af547', '4d187a3c2e436da9'],
  ['es', '4bf239c3d6670a69', 'b18ba3e518eb5772'],
  ['de', '33bcc19f8cc3c00a', '803efff8c05a29dc'],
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
