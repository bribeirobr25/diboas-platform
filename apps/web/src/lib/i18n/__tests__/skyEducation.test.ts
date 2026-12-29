/**
 * SKY-EDU-1 · Sky's education texts are exactly the ones the founder approved (market clean-up
 * W-D2 PR B, register `5.935`; D3 under LC-RR-01-01, D10; spec v6 §1.4 as corrected by its
 * five-agent audit). Since plan P34 (`5.1136`, 2026-12-29) the strategies table and its Sky row are
 * gone with `/strategies`; Sky's card no longer names diBoaS strategies (the founder's yes as
 * Legal owner, `decisions/DR-2026-12-29-p34-founder-answers.md`).
 *
 * - Every shown leaf is pinned: Sky's card and Spark's card ×4 are each hashed whole (SHA-256 of
 *   the object with its keys sorted), so an edited, added or removed leaf fails until the founder
 *   approves the text and the pin changes. The one exception is `details.tvl`, which the TVL
 *   refresh rewrites: it may carry no earn word (the wall's own pattern).
 * - No leaf of the two says "savings" in any language (the founder's 2026-11-11 rule; "Spark" is
 *   exempt, "Sparkonto" is not), after zero-width characters are removed.
 * - The card says you can lose some or all of what you put in (principal risk).
 * - Dropped from the spec, recorded: "no leaf except the summary names USDS" (the approved card
 *   names USDS on purpose: "the protocol behind DAI and USDS", "Holding USDS alone pays nothing").
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../../../../../..');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
type Locale = (typeof LOCALES)[number];
const read = (locale: Locale, ns: string) =>
  JSON.parse(readFileSync(join(ROOT, 'packages/i18n/translations', locale, `${ns}.json`), 'utf8'));
const PATTERNS = JSON.parse(
  readFileSync(join(ROOT, 'config/genius-wall-patterns.json'), 'utf8')
) as { earn: string };
const EARN = new RegExp(`(?:${PATTERNS.earn})`, 'i');

/** The object with `details.tvl` removed and its keys sorted at every level, hashed. */
function pin(value: Record<string, unknown>): string {
  const sorted = (v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v as object)
            .sort()
            .filter((k) => k !== 'tvl')
            .map((k) => [k, sorted((v as Record<string, unknown>)[k])])
        )
      : v;
  return createHash('sha256')
    .update(JSON.stringify(sorted(value)))
    .digest('hex')
    .slice(0, 16);
}

/** Every string leaf under a value, with its path. */
function leaves(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}

const texts = (locale: Locale) => {
  const cards = read(locale, 'protocols').cards;
  return {
    sky: cards.sky,
    spark: cards.sparkProtocol,
  };
};

const PINNED: Record<Locale, { sky: string; spark: string }> = {
  en: { sky: 'b9205bb35e19a7a9', spark: '2ee063169347438a' },
  'pt-BR': { sky: 'e98c6ea10ffc10b6', spark: '057a3220943b0736' },
  es: { sky: '51545387c2fbbcdd', spark: 'c1a631bb1f58ad96' },
  de: { sky: 'e36cf2f42ec6e075', spark: 'd146131c80ace7e1' },
};
const PRINCIPAL: Record<Locale, RegExp> = {
  en: /lose some or all of what you put in/,
  'pt-BR': /perder parte ou todo o valor que aplicou/,
  es: /perder parte o la totalidad de lo que aportaste/,
  de: /einen Teil oder alles verlieren, was du eingezahlt hast/,
};
const SAVINGS =
  /savings?|poup[aeoá]|ahorr|economiz|(?:\b|ge|an|er)spar(?!k\b)|tagesgeld|festgeld|caderneta/i;
const ZERO_WIDTH = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;

describe('SKY-EDU-1: Sky is described as approved', () => {
  it.each(LOCALES)('should ship exactly the approved card and Spark card (%s)', (locale) => {
    const { sky, spark } = texts(locale);
    expect({ sky: pin(sky), spark: pin(spark) }).toEqual(PINNED[locale]);
  });

  it.each(LOCALES)('should carry no earn word in the refreshed TVL figures (%s)', (locale) => {
    const { sky, spark } = texts(locale);
    for (const tvl of [sky.details.tvl, spark.details.tvl] as string[])
      expect(tvl).not.toMatch(EARN);
  });

  it.each(LOCALES)('should say "savings" in no leaf, in any language (%s)', (locale) => {
    const { sky, spark } = texts(locale);
    for (const [path, text] of [...leaves(sky, 'sky'), ...leaves(spark, 'spark')])
      expect(text.replace(ZERO_WIDTH, ''), path).not.toMatch(SAVINGS);
  });

  it.each(LOCALES)('should state the principal risk in the card (%s)', (locale) => {
    expect(texts(locale).sky.description).toMatch(PRINCIPAL[locale]);
  });
});
