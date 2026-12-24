/** Every Learn story is registered everywhere a page must be: search, share, sitemap, Learn's cards, audits (docs #387). */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { isValidPageType, PAGE_CONFIGS, type OGPageType } from '@/lib/og/templates';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { STORY_CARDS } from '../cards';
import { generateStoryMetadata } from '../metadata';
import { STORIES, type StoryId } from '../registry';

const ROOT = path.resolve(__dirname, '../../../../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const texts = (locale: string, ns: string) =>
  JSON.parse(read(`packages/i18n/translations/${locale}/${ns}.json`));

describe.each(Object.keys(STORIES) as StoryId[])('story page %s', (id) => {
  const story = STORIES[id];

  it('should have a page of its own that names this story twice: metadata and article', () => {
    const page = read(`apps/web/src/app/[locale]/(landing)${story.path}/page.tsx`);
    expect(page.match(/'([a-z0-9-]+)',\n\s+\(isValidLocale/)?.[1]).toBe(id);
    expect(page).toContain(`<StoryPage id="${id}"`);
  });

  it.each(SUPPORTED_LOCALES)('should publish its own search and share texts in %s', async (l) => {
    const { title, description } = texts(l, 'stories')[id];
    expect(title.length).toBeLessThanOrEqual(65);
    expect(description.length).toBeGreaterThanOrEqual(50);
    expect(description.length).toBeLessThanOrEqual(170);
    const meta = await generateStoryMetadata(id, l);
    expect(JSON.stringify(meta.title)).toContain(title);
    expect(meta.description).toBe(description);
    expect(JSON.stringify(meta.openGraph)).toContain(`/api/og/${story.ogType}`);
    expect(String(meta.alternates?.canonical)).toMatch(new RegExp(`/${l}${story.path}$`));
  });

  it.each(SUPPORTED_LOCALES)('should show the same title and text on its Learn card in %s', (l) => {
    const card = texts(l, 'learn').stories[id];
    const own = texts(l, 'stories')[id];
    expect([card.title, card.body, card.kicker]).toEqual([own.title, own.description, own.format]);
    expect(card.cta.length).toBeGreaterThan(0);
    expect(STORY_CARDS.find((c) => c.id === id)?.href).toBe(story.path);
  });

  it('should be in the English fallback, the share card, the sitemap and llms.txt', () => {
    const en = texts('en', 'stories')[id];
    const seo = PAGE_SEO_CONFIG[`learn/${id}`];
    expect([seo.title, seo.description]).toEqual([en.title, en.description]);
    expect(isValidPageType(story.ogType)).toBe(true);
    expect(PAGE_CONFIGS[story.ogType as OGPageType].title).toBe(en.title);
    const sitemap = read('apps/web/src/app/sitemap.ts');
    expect(sitemap).toContain(`'${story.path}': '${story.ogType}'`);
    expect(sitemap).toMatch(new RegExp(`'${story.path}': 0\\.\\d`));
    expect(read('apps/web/public/llms.txt')).toContain(`https://diboas.com/en${story.path}`);
  });

  it('should be checked by the accessibility, speed, title and breadcrumb audits', () => {
    for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
      for (const l of ['en', 'de'])
        expect(read(file), file).toContain(`http://localhost:3000/${l}${story.path}"`);
    for (const spec of ['pageTitles', 'breadcrumbs'])
      expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain(`'${story.path}'`);
  });
});
