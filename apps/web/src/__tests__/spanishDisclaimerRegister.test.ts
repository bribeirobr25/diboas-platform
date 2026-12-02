/**
 * C2-S G6a (`5.178`; founder M1, DR-2026-11-19): the two Spanish disclaimers on every /market view
 * address the reader the same way — tú, like the rest of the site.
 *
 * `MarketViewShell` renders the product disclaimer (`data/market/shared/product-disclaimer.json`,
 * through each view's loader) directly above the host's regulatory one
 * (`disclaimer.host.regulatory`, looked up in the VIEW's namespace first, then `market`). The first
 * said "Siempre tome decisiones según sus propias circunstancias" (usted) and the second "tu
 * capital está en riesgo" (tú): two adjacent paragraphs, two registers. German (du/du) was the
 * control showing it was drift, not a legal carve-out.
 *
 * G6a audit: a word list cannot prove a register (10 of 13 planted usted forms passed it), and the
 * page does not read only `market.json`. So the guard (1) resolves the text each view renders the
 * way the shell does, (2) checks the loaders read the one shared file, and (3) pins every Spanish
 * text to the sha256 of its approved wording: any edit fails until someone re-reads it in tú.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARKET_VIEWS } from '@/lib/market/viewRegistry';

const REPO = join(__dirname, '../../../..');
const readJson = (rel: string) => JSON.parse(readFileSync(join(REPO, rel), 'utf8'));
const fingerprint = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
const SHARED = 'apps/web/data/market/shared/product-disclaimer.json';
const FIXTURE = 'apps/web/src/lib/analytics-sdk/fixtures/product-disclaimer.json';
const LOADERS = 'apps/web/src/lib/analytics-sdk/loaders';

/** The host line a view renders: its own namespace first, then `market` (MarketViewShell's `t`). */
function hostLine(namespace: string): string {
  const own = readJson(`packages/i18n/translations/es/${namespace}.json`);
  const shared = readJson('packages/i18n/translations/es/market.json');
  return own?.disclaimer?.host?.regulatory ?? shared.disclaimer.host.regulatory;
}

/** Approved wording, pinned (2026-12-01): re-read in tú, then update the pin. */
const APPROVED = {
  product: '326a0411f8dd4dd7',
  fixture: '5c05eb143ce17c16',
  host: 'ba75d1bd0314b4be',
} as const;

/** usted forms; a backstop to the pins, read with look-alike and invisible characters removed. */
const USTED = [/\busted(es)?\b/i, /\btome\b/i, /\bsus propias\b/i, /\bsu capital\b/i];
const normalise = (s: string) =>
  s
    .normalize('NFC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u202F\u2007]/g, ' ');

describe('5.178: both Spanish disclaimers speak in tú', () => {
  const views = Object.values(MARKET_VIEWS).filter((v) => v.status !== 'announced');

  it('should resolve the host line of every live view to the approved tú text', () => {
    expect(views.length).toBeGreaterThanOrEqual(2);
    for (const v of views)
      expect(fingerprint(hostLine(v.namespace)), `${v.slug}: the host line it renders`).toBe(
        APPROVED.host
      );
  });

  it('should read the product disclaimer from the one shared file in every view loader', () => {
    const loaders = readdirSync(join(REPO, LOADERS)).filter((f) => f.endsWith('.server.ts'));
    expect(loaders.length).toBeGreaterThanOrEqual(2);
    for (const f of loaders) {
      const src = readFileSync(join(REPO, LOADERS, f), 'utf8');
      const imports = [...src.matchAll(/from\s+'([^']*product-disclaimer[^']*)'/g)].map(
        (m) => m[1]
      );
      expect(imports, f).toEqual(['@/../data/market/shared/product-disclaimer.json']);
    }
  });

  it('should keep every Spanish disclaimer at its approved tú wording (pinned)', () => {
    expect(fingerprint(readJson(SHARED).text.es)).toBe(APPROVED.product);
    expect(fingerprint(readJson(FIXTURE).text.es)).toBe(APPROVED.fixture);
    expect(readJson(SHARED).text.es).toContain(
      'Siempre toma decisiones según tus propias circunstancias.'
    );
  });

  const MARKER_CASES: Array<[string, () => string]> = [
    ['the product disclaimer', () => readJson(SHARED).text.es],
    ['the fixture', () => readJson(FIXTURE).text.es],
    ...Object.values(MARKET_VIEWS).map((v): [string, () => string] => [
      `the ${v.slug} host line`,
      () => hostLine(v.namespace),
    ]),
  ];
  it.each(MARKER_CASES)('should use no usted marker in %s', (_name, text) => {
    expect(USTED.filter((re) => re.test(normalise(text()))).map(String)).toEqual([]);
  });
});
