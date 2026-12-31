/**
 * The approved texts of the seven talks and the four extra ones (docs #465, #482), pinned per language (docs #413, `LEARN_WORK.md` section 0).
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
    '4f9b09e009ba9807',
    '67a5bfbc8076efd0',
    '96a15ebc9e7a355c',
    'ac28e1fb3442ba06',
  ],
  'money-objective': [
    'bbfa34751539e222',
    '53083ffff907a045',
    '5985192a3e5cfa98',
    'f0f757e69b740ac8',
  ],
  'pay-yourself-first': [
    '02e520bf8d705188',
    '6fa9bfa6357eb833',
    'dc37a24df72938b0',
    '7839185ca8e74ae0',
  ],
  'ten-percent': ['e7663e91db3ee5c4', '480fafd53e228d32', 'a49f702aed28e20c', 'b0befe7b1577f465'],
  'seventy-percent': [
    '295bc527584c4f88',
    'd0666dd063708830',
    '76bfca6514887863',
    'ad4ee20322f21076',
  ],
  // + beat3.relatedToolLink, #481 §8's words (plan L29 B3, BAR's overnight delegation 8234973093).
  'clearing-debt': ['7b25733bf5e040ef', '6d54240edece1d32', '59455a7f891e9900', 'c21eafadfca0a290'],
  'putting-it-together': [
    '8f5f43beffaf3b99',
    '51447457d8ce8749',
    '5bc687d4c96f79d8',
    '7650bbd6544792a7',
  ],
  // The two extra talks (docs #465), from the handoff's scripts as plan L26 records them.
  'where-saving-can-come-from': [
    '6188e0deb5172d4b',
    'fbae5bb41860f197',
    '913b69dd49383380',
    'd7f054a4cecb5656',
  ],
  'saving-at-your-pace': [
    'ccebcd5d46467d9c',
    'f8751b47decf0f19',
    'd938ff85e92d2a7b',
    '48c38af7cbfb1a28',
  ],
  // C and D (docs #482): L30 v3, approved by BAR (package 8224555977); BAR's native read and Legal/Brand approval on
  // 2026-12-30 (decision record DR-2026-12-30-learn-owner-decisions-a-b-d).
  // Plus `beat3.resourceLink`, #482's approved link text to the third workbook (plan L34 PR 2, after it went live).
  'received-money': [
    '158bd2c0cbc6772c',
    '4e706ec47096a5e8',
    '93d691ab8654d8d6',
    '756fd323e5ba5b50',
  ],
  // Back to the C/D release's approved print: the tool sentence returns with calculator 12 (plan L29 B3); plus
  // `beat3.resourceLink`, #482's approved link text to the third workbook (plan L34 PR 2).
  'money-paths': ['c23038c73a6e1e8e', '7eade675a2e7d806', 'c3089edba8a43e03', '9a5203e0339586fc'],
};

describe('approved talk texts', () => {
  it.each(Object.values(LESSONS).map((t) => [t.id, t.namespace] as const))(
    'should be the approved ones in four languages: %s',
    (id, ns) => {
      expect(LOCALES.map((l) => fingerprint(l, id, ns))).toEqual(APPROVED[id]);
    }
  );
});
