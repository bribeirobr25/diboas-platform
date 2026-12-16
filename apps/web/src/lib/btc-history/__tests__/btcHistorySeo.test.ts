/**
 * /learn/bitcoin-history's search texts (plan P18, D-A11): btc-history's localized page.title and page.description,
 * within diBoaS's SEO bounds in every language, with the English PAGE_SEO_CONFIG fallback equal to the catalogue, and
 * the page reachable from the sitemap, its own share card and llms.txt.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { isValidPageType, PAGE_CONFIGS } from '@/lib/og/templates';
import { BTC_HISTORY_OG_TYPE, BTC_HISTORY_PATH, BTC_HISTORY_SEO_KEY } from '../metadata';

const ROOT = path.resolve(__dirname, '../../../../../..');
const page = (locale: string) =>
  JSON.parse(
    readFileSync(
      path.join(ROOT, `packages/i18n/translations/${locale}/btc-history-ui.json`),
      'utf8'
    )
  ).page as { title: string; description: string };

describe('btc-history search texts', () => {
  it('should keep the English fallback equal to the catalogue', () => {
    const entry = PAGE_SEO_CONFIG[BTC_HISTORY_SEO_KEY];
    expect(entry.title).toBe(page('en').title);
    expect(entry.description).toBe(page('en').description);
  });

  it.each(SUPPORTED_LOCALES)(
    'should keep the %s title and description within the bounds',
    (locale) => {
      const { title, description } = page(locale);
      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThanOrEqual(65);
      expect(description.length).toBeGreaterThanOrEqual(50);
      expect(description.length).toBeLessThanOrEqual(170);
      expect(title + description).not.toContain('—');
    }
  );

  it('should give the page its own share card and list it in llms.txt', () => {
    expect(isValidPageType(BTC_HISTORY_OG_TYPE)).toBe(true);
    expect(PAGE_CONFIGS[BTC_HISTORY_OG_TYPE].title).toBe(page('en').title);
    const sitemap = readFileSync(path.join(ROOT, 'apps/web/src/app/sitemap.ts'), 'utf8');
    expect(sitemap).toContain(`'${BTC_HISTORY_PATH}': '${BTC_HISTORY_OG_TYPE}'`);
    expect(readFileSync(path.join(ROOT, 'apps/web/public/llms.txt'), 'utf8')).toContain(
      `https://diboas.com/en${BTC_HISTORY_PATH}`
    );
  });
});
