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
    '5bd39e94471bb160',
    '80c4e48c5780d9d5',
    'd12c16d0bd07a811',
    'f88d71dabe073ee2',
  ],
  'money-objective': [
    '96bcf0c44b1b86a4',
    '9476a12c27a94665',
    'ae34eb4760354b8e',
    'baf321efb132354d',
  ],
  'pay-yourself-first': [
    'd14a49e073245037',
    '57e57dfc24acb818',
    'b536ff06ecb26985',
    '99d539ba12702059',
  ],
  'ten-percent': ['4f57a2ec57ab7266', '358be8f23bc30540', 'b48877dc0e993e93', '852435635f582be4'],
  'seventy-percent': [
    'c762aadf97513d18',
    '616811cf1749b235',
    '3153559877a74e1b',
    '64d25da0d84716f3',
  ],
  'clearing-debt': ['2d3561585ca9954c', '0af2f5f354d3513b', '75adecdefa1daaf7', '5da6a83b4c07a5ae'],
  'putting-it-together': [
    '93a1815ff3107883',
    '209f05a6c222b0b5',
    '76837ddd89d687af',
    '0ff10793711ed52a',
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
