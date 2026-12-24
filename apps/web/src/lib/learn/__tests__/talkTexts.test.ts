/**
 * The approved texts of the seven talks, pinned per language (docs #413, `LEARN_WORK.md` section 0).
 *
 * A fingerprint of every text a talk's catalogue holds. A swapped, lost, untranslated or edited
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

const fingerprint = (locale: string, ns: string) =>
  createHash('sha256')
    .update(
      flat(JSON.parse(readFileSync(join(ROOT, locale, `${ns}.json`), 'utf8')))
        .sort()
        .join('\n')
    )
    .digest('hex')
    .slice(0, 16);

/** Per talk: en, pt-BR, es, de. */
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const APPROVED: Record<string, readonly [string, string, string, string]> = {
  'compound-interest': [
    'd41588a6548dc7c4',
    '761525032a131b20',
    '66ac00659aebe029',
    '77fe5b249471c4d0',
  ],
  'money-objective': [
    'adefdbed41dfb42a',
    'b79df05a21fbcd17',
    '70b8ce38ef28f5aa',
    '5a39b3507843ce26',
  ],
  'pay-yourself-first': [
    'f70eb73e37e5c05b',
    '104ae39cb355dc4e',
    '1b1d572f39add34d',
    'dc299dfacfba2b5e',
  ],
  'ten-percent': ['39893da97d1fb512', '2723a6afb90d7f2f', 'ba101023f9dbeccb', '2ed4f538cf28a53b'],
  'seventy-percent': [
    '6712fc39a81a529b',
    'ddcfa77acd2cda2c',
    'ef90cff25d61a99d',
    'c0d74e3440dc36c4',
  ],
  'clearing-debt': ['efa9515b7dd27b81', 'eef6341926c2b021', 'b7db28f26fc590ac', '713430c2eaf02569'],
  'putting-it-together': [
    '9bf17b1b4095f9e4',
    'b7cdb653a23ab68e',
    '5c312327a0d5615b',
    '08d1f92ac2fb4a53',
  ],
};

describe('approved talk texts', () => {
  it.each(Object.values(LESSONS).map((t) => [t.id, t.namespace] as const))(
    'should be the approved ones in four languages: %s',
    (id, ns) => {
      expect(LOCALES.map((l) => fingerprint(l, ns))).toEqual(APPROVED[id]);
    }
  );
});
