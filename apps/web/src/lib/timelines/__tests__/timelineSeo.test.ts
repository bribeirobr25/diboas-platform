/**
 * The timelines' search texts: within diBoaS's SEO bounds in every language, the English PAGE_SEO_CONFIG fallback equal
 * to the catalogue, and each page reachable from the sitemap, its own share card and llms.txt.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { generateTimelineMetadata, timelinePath } from '../metadata';
import { catalogue, WEB } from './catalogue';

describe.each([
  ['gold-history', '/learn/gold-history'],
  ['payment-history', '/learn/payment-history'],
] as const)('search texts of %s', (namespace, address) => {
  const page = (locale: string) => catalogue(namespace, locale).page;

  it('should keep its address and the English fallback equal to the catalogue', () => {
    expect(timelinePath(namespace)).toBe(address);
    const entry = PAGE_SEO_CONFIG[`learn/${namespace}`];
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
    }
  );

  it('should give the page its own share card and list it in llms.txt', () => {
    const sitemap = readFileSync(path.join(WEB, 'src/app/sitemap.ts'), 'utf8');
    expect(sitemap).toContain(`'${address}': 'learn-${namespace}'`);
    expect(sitemap).toMatch(new RegExp(`'${address}': 0\\.\\d`));
    expect(readFileSync(path.join(WEB, 'public/llms.txt'), 'utf8')).toContain(
      `[${page('en').title}](https://diboas.com/en${address})`
    );
  });

  it.each(SUPPORTED_LOCALES)(
    'should publish the catalogue texts and share card in %s',
    async (l) => {
      const { title, searchTitle, description } = page(l);
      const meta = await generateTimelineMetadata(namespace, l);
      expect(searchTitle).not.toBe(title);
      expect(meta.title).toBe(searchTitle);
      // The shared link keeps the page's own name.
      expect([meta.openGraph?.title, meta.twitter?.title]).toEqual([title, title]);
      expect(meta.description).toBe(description);
      expect(JSON.stringify(meta.openGraph)).toContain(`/api/og/learn-${namespace}?locale=${l}`);
      expect(String(meta.alternates?.canonical)).toContain(address);
    }
  );
});
