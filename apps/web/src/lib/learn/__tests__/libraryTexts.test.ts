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
  ['en', 'af913fef60d721bd', '037a4be749fe28e2'],
  ['pt-BR', '84dd86e8933b2540', '234d7b7fac1a4b1d'],
  ['es', '369b431aea8b9fed', '7c5ee178558798ff'],
  ['de', 'ec95425068d34e82', 'bdd2a266a4cb55d6'],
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
