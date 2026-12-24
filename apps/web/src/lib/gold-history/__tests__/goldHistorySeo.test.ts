/**
 * /learn/gold-history's search texts: within diBoaS's SEO bounds in every language, the English PAGE_SEO_CONFIG fallback
 * equal to the catalogue, and the page reachable from the sitemap, its own share card and llms.txt.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import {
  generateGoldHistoryMetadata,
  GOLD_HISTORY_OG_TYPE,
  GOLD_HISTORY_PATH,
  GOLD_HISTORY_SEO_KEY,
} from '../metadata';

const ROOT = path.resolve(__dirname, '../../../../../..');
const page = (locale: string) =>
  JSON.parse(
    readFileSync(path.join(ROOT, `packages/i18n/translations/${locale}/gold-history.json`), 'utf8')
  ).page as { title: string; searchTitle: string; description: string };

describe('gold history search texts', () => {
  it('should keep the English fallback equal to the catalogue', () => {
    const entry = PAGE_SEO_CONFIG[GOLD_HISTORY_SEO_KEY];
    expect(entry.title).toBe(page('en').searchTitle);
    expect(entry.description).toBe(page('en').description);
  });

  it.each(SUPPORTED_LOCALES)(
    'should keep the %s title and description within the bounds',
    (locale) => {
      const { title, searchTitle, description } = page(locale);
      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThanOrEqual(65);
      expect(searchTitle.length).toBeGreaterThanOrEqual(15);
      expect(searchTitle.length).toBeLessThanOrEqual(locale === 'en' ? 65 : 80);
      expect(description.length).toBeGreaterThanOrEqual(50);
      expect(description.length).toBeLessThanOrEqual(170);
      expect(title + searchTitle + description).not.toContain('—');
    }
  );

  it('should give the page its own share card and list it in llms.txt', () => {
    const sitemap = readFileSync(path.join(ROOT, 'apps/web/src/app/sitemap.ts'), 'utf8');
    expect(sitemap).toContain(`'${GOLD_HISTORY_PATH}': '${GOLD_HISTORY_OG_TYPE}'`);
    expect(readFileSync(path.join(ROOT, 'apps/web/public/llms.txt'), 'utf8')).toContain(
      `https://diboas.com/en${GOLD_HISTORY_PATH}`
    );
  });
});

describe('gold history metadata', () => {
  it.each(SUPPORTED_LOCALES)(
    'should publish the catalogue texts and share card in %s',
    async (l) => {
      const { title, searchTitle, description } = page(l);
      const meta = await generateGoldHistoryMetadata(l);
      expect(searchTitle).not.toBe(title);
      expect(meta.title).toBe(searchTitle);
      // The shared link keeps the page's own name.
      expect([meta.openGraph?.title, meta.twitter?.title]).toEqual([title, title]);
      expect(meta.description).toBe(description);
      expect(JSON.stringify(meta.openGraph)).toContain(`/api/og/learn-gold-history?locale=${l}`);
      expect(String(meta.alternates?.canonical)).toContain('/learn/gold-history');
    }
  );
});
