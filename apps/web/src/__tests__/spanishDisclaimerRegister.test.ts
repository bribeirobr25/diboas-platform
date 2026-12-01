/**
 * C2-S G6a (`5.178`; founder M1, DR-2026-11-19): the two Spanish disclaimers on every /market view
 * address the reader the same way — tú, like the rest of the site.
 *
 * `MarketViewShell` renders the product disclaimer (`data/market/shared/product-disclaimer.json`)
 * directly above the host's regulatory one (`market.json#disclaimer.host.regulatory`). The first
 * said "Siempre tome decisiones según sus propias circunstancias" (usted) and the second "tu
 * capital está en riesgo" (tú): two adjacent paragraphs, two registers. German (du/du) was the
 * control showing it was drift, not a legal carve-out. The Storybook fixture copy follows too.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = join(__dirname, '../../../..');
const readJson = (rel: string) => JSON.parse(readFileSync(join(REPO, rel), 'utf8'));

const TEXTS: ReadonlyArray<readonly [name: string, text: () => string]> = [
  [
    'the live product disclaimer',
    () => readJson('apps/web/data/market/shared/product-disclaimer.json').text.es,
  ],
  [
    'the product disclaimer fixture',
    () => readJson('apps/web/src/lib/analytics-sdk/fixtures/product-disclaimer.json').text.es,
  ],
  [
    'the host regulatory disclaimer',
    () => readJson('packages/i18n/translations/es/market.json').disclaimer.host.regulatory,
  ],
];

/** usted forms that appeared, or would appear, in a disclaimer's closing advice. */
export const USTED = [/\busted(es)?\b/i, /\btome\b/i, /\bsus propias\b/i, /\bsu capital\b/i];

describe('5.178: both Spanish disclaimers speak in tú', () => {
  it.each(TEXTS)('should use no usted form in %s', (_name, text) => {
    const found = USTED.filter((re) => re.test(text())).map(String);
    expect(found).toEqual([]);
  });

  it('should keep the approved tú closing line in the product disclaimer', () => {
    for (const [, text] of TEXTS.slice(0, 2))
      expect(text()).toContain('Siempre toma decisiones según tus propias circunstancias.');
  });

  it('should keep the host disclaimer in tú (the control)', () => {
    expect(TEXTS[2][1]()).toContain('tu capital está en riesgo');
  });
});
