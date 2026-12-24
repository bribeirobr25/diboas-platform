/**
 * The approved texts of the seven talks, pinned per language (docs #413, `LEARN_WORK.md` section 0).
 *
 * A fingerprint of every text in a talk's own catalogue, with its name and line from `learn.json`. A swapped, lost, untranslated or edited
 * text changes it. When a text changes ON PURPOSE (approved), update the line this test prints.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LESSONS } from '@/lib/learn';

const ROOT = join(__dirname, '../../../../../../packages/i18n/translations');

const flat = (node: unknown, path = ''): string[] =>
  node !== null && typeof node === 'object'
    ? Object.entries(node).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k))
    : [`${path}=${String(node)}`];

const read = (locale: string, ns: string) =>
  JSON.parse(readFileSync(join(ROOT, locale, `${ns}.json`), 'utf8'));

const fingerprint = (locale: string, id: string, ns: string) =>
  createHash('sha256')
    .update(
      [...flat(read(locale, ns)), ...flat(read(locale, 'learn').arc[id], 'arc')].sort().join('\n')
    )
    .digest('hex')
    .slice(0, 16);

/** Per talk: en, pt-BR, es, de. */
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const APPROVED: Record<string, readonly [string, string, string, string]> = {
  'compound-interest': [
    '2e296a119efdd433',
    '18ab6b4e3a196e0a',
    '99cc12e79ab23fa1',
    'c406be6a28edfd40',
  ],
  'money-objective': [
    '54d5ebcc3288f513',
    '40a59072722c9bc8',
    'e74e839009b8da43',
    'e9b23ddf4cba8278',
  ],
  'pay-yourself-first': [
    '9f81b61b9a974a31',
    '8a68977236047ef0',
    'f29a4f4b742e0653',
    'fc8290977ac30ac6',
  ],
  'ten-percent': ['c363ed67c854772e', '9440b1f16e46e687', 'ae254c60099a7a06', '98a0580e92c563d9'],
  'seventy-percent': [
    '2bd13971255130b9',
    '357c50101172c68e',
    '94186ba12416fcf0',
    '2628e10556384037',
  ],
  'clearing-debt': ['8632fae96a9baab3', '493c58e8c256d5d0', 'bc47418726353e35', '413fa891dd0435b8'],
  'putting-it-together': [
    'ac96782f60c01def',
    '9e35e6e4df052aef',
    '40bb21f372dbea00',
    'd23653985065a00f',
  ],
};

describe('approved talk texts', () => {
  it.each(Object.values(LESSONS).map((t) => [t.id, t.namespace] as const))(
    'should be the approved ones in four languages: %s',
    (id, ns) => {
      expect(LOCALES.map((l) => fingerprint(l, id, ns))).toEqual(APPROVED[id]);
    }
  );
});
