/**
 * Every address of a story or timeline opens that story, with that story's search title and address: a page file is
 * copied from its neighbour, and a name left behind would show one story under the address of another.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { catalogue, WEB } from '@/lib/timelines/__tests__/catalogue';
import { STORIES, type StoryId } from '../registry';

interface PageModule {
  generateMetadata: (props: unknown) => Promise<Metadata>;
  default: (props: unknown) => Promise<{ props: Record<string, unknown> }>;
}
const LEARN = path.join(WEB, 'src/app/[locale]/(landing)');
const open = (address: string): Promise<PageModule> =>
  import(/* @vite-ignore */ path.join(LEARN, address, 'page.tsx'));
const at = (locale: string) => ({ params: Promise.resolve({ locale }) });

const stories = (Object.keys(STORIES) as StoryId[]).map((id) => [id, STORIES[id].path] as const);
const timelines = readdirSync(path.join(WEB, 'src/lib'))
  .filter((name) => existsSync(path.join(WEB, 'src/lib', name, 'timeline.json')))
  .map((name) => [name, `/learn/${name}`] as const);

const searchTitle = (kind: 'story' | 'timeline', id: string, locale: string) =>
  kind === 'timeline'
    ? catalogue(id, locale).page.searchTitle
    : (catalogue('stories', locale) as unknown as Record<string, { searchTitle: string }>)[id]
        .searchTitle;

describe.each([
  ...stories.map(([id, address]) => ['story', id, address] as const),
  ...timelines.map(([id, address]) => ['timeline', id, address] as const),
])('the page of the %s %s', (kind, id, address) => {
  it('should open its own story under its own address', async () => {
    const page = await open(address);
    for (const locale of SUPPORTED_LOCALES) {
      const { props } = await page.default(at(locale));
      expect(props.locale).toBe(locale);
      const { namespace } = (props.timeline ?? {}) as { namespace?: string };
      expect(kind === 'story' ? props.id : namespace).toBe(id);
      const { title, alternates } = await page.generateMetadata(at(locale));
      expect(JSON.stringify(title), locale).toContain(searchTitle(kind, id, locale));
      expect(String(alternates?.canonical), locale).toMatch(new RegExp(`/${locale}${address}$`));
    }
  });

  it('should fall back to the English search texts for an unknown language', async () => {
    const { title } = await (await open(address)).generateMetadata(at('xx'));
    expect(JSON.stringify(title)).toContain(searchTitle(kind, id, 'en'));
  });
});
