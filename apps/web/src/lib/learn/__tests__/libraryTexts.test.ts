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
  ['en', 'ec5a454009ebb232', '90d39b28b1829f44'],
  ['pt-BR', '19dc18124e7d5945', 'ebef9c700465bf38'],
  ['es', '5ebe2a31da1d36da', '459e4b6dc79f7673'],
  ['de', '807f1c8ea7df7e5c', 'a355fa36f8948ae4'],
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
