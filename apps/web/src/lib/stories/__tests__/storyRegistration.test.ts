/** Every Learn story is registered everywhere a page must be: search, share, sitemap, Learn's cards, audits (docs #387). */
import { readdirSync, readFileSync } from 'node:fs';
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

const CTA = {
  en: 'Read the story',
  'pt-BR': 'Ler a história',
  es: 'Leer la historia',
  de: 'Geschichte lesen',
};
/** The share card's second line and the llms.txt line: English texts outside the catalogue. */
const ELSEWHERE: Record<StoryId, [string, string]> = {
  'monetary-reforms': [
    'Brazil, Argentina and Zimbabwe: three true stories',
    'Brazil 1994, Argentina 2001-02 and Zimbabwe 2024, and what they show about money and plans, with sources',
  ],
  'franklin-compound-interest': [
    "Benjamin Franklin's two-hundred-year plan",
    "Benjamin Franklin's gift of 1790 to Boston and Philadelphia, and what interest on interest means, with sources",
  ],
  'growth-is-not-a-straight-line': [
    'Down 20%, up 20%. Back to the start?',
    'Why 20% down and 20% up is not back at the start, and how that differs from an agreed interest rate, with invented numbers and sources',
  ],
  'germany-hyperinflation-1923': [
    'Germany, 1914–1923',
    'Daily life in Germany in 1923, when prices changed every day, and what purchasing power means, with sources and two archive photographs',
  ],
};
const SRC = path.join(ROOT, 'apps/web/src');
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (f) => /\.tsx?$/.test(f) && !f.includes('__tests__')
);

describe('the set of stories', () => {
  it('should be the same in the registry, the Learn cards and the routes', () => {
    const ids = Object.keys(STORIES);
    expect(STORY_CARDS.map((c) => c.id)).toEqual(ids);
    const routes = sources
      .filter((f) => f.endsWith('page.tsx'))
      .flatMap((f) => read(`apps/web/src/${f}`).match(/<StoryPage id="([^"]+)"/)?.[1] ?? []);
    expect(routes.sort()).toEqual([...ids].sort());
    expect(read('apps/web/src/components/Sections/LearnIndex/LearnIndex.tsx')).toContain(
      '<StoryCards />'
    );
  });

  it('should stay on the server: no browser code reads the registry, and the article is not browser code', () => {
    const client = (f: string) => /^\s*['"]use client['"]/m.test(read(`apps/web/src/${f}`));
    const reads = sources.filter((f) =>
      /^import (?!type)[^;]*from ['"](@\/lib\/stories|\.)\/registry['"]/m.test(
        read(`apps/web/src/${f}`)
      )
    );
    const own = reads.filter((f) => /stories|StoryArticle|Stor(y|ies)/.test(f));
    expect(own.length).toBeGreaterThan(1);
    expect(own.filter(client)).toEqual([]);
    expect(
      sources.filter((f) => f.startsWith('components/Pages/StoryArticle/')).filter(client)
    ).toEqual([]);
    expect(
      sources.filter(client).filter((f) => read(`apps/web/src/${f}`).includes('stories/registry'))
    ).toEqual([]);
  });
});

describe.each(Object.keys(STORIES) as StoryId[])('story page %s', (id) => {
  const story = STORIES[id];

  it('should have a page of its own that names this story twice: metadata and article', () => {
    const page = read(`apps/web/src/app/[locale]/(landing)${story.path}/page.tsx`);
    expect(page.match(/'([a-z0-9-]+)',\n\s+\(isValidLocale/)?.[1]).toBe(id);
    expect(page).toContain(`<StoryPage id="${id}"`);
    // The root layout reads the request's language for <html lang>.
    expect(page).toContain("export const dynamic = 'force-dynamic'");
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
    expect(card.cta).toBe(CTA[l]);
    expect(STORY_CARDS.find((c) => c.id === id)?.href).toBe(story.path);
  });

  it('should be in the English fallback, the share card, the sitemap and llms.txt', () => {
    const en = texts('en', 'stories')[id];
    const seo = PAGE_SEO_CONFIG[`learn/${id}`];
    expect([seo.title, seo.description]).toEqual([en.title, en.description]);
    expect(isValidPageType(story.ogType)).toBe(true);
    expect(PAGE_CONFIGS[story.ogType as OGPageType].title).toBe(en.title);
    expect(PAGE_CONFIGS[story.ogType as OGPageType].subtitle).toBe(ELSEWHERE[id][0]);
    expect(PAGE_CONFIGS[story.ogType as OGPageType].badge).toBe('Learn');
    const sitemap = read('apps/web/src/app/sitemap.ts');
    expect(sitemap).toContain(`'${story.path}': '${story.ogType}'`);
    expect(sitemap).toMatch(new RegExp(`'${story.path}': 0\\.\\d`));
    expect(read('apps/web/public/llms.txt')).toContain(
      `[${en.title}](https://diboas.com/en${story.path}): ${ELSEWHERE[id][1]}
`
    );
  });

  it('should be checked by the accessibility, speed, title and breadcrumb audits', () => {
    for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
      for (const l of ['en', 'de'])
        expect(read(file), file).toContain(`http://localhost:3000/${l}${story.path}"`);
    expect(read('tests/e2e/stories.spec.ts')).toContain(`'${id}': {`);
    for (const spec of ['pageTitles', 'breadcrumbs'])
      expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain(`'${story.path}'`);
  });
});
