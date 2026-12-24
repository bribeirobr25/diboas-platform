/**
 * SHARE-PIC-1 (register 5.1169, point 5): a shared page shows a picture of its own, in the language of the page.
 * The words on the pictures are pinned in `lib/og/__tests__/templates.test.ts`; here is what a network receives.
 */
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
/** The pages whose picture is not named like their address. */
const NAMES: Record<string, string> = { '': 'b2c', business: 'b2b' };
/** Its pictures are files, one per language (workbook.spec.ts). */
const WORKBOOK = 'tools/resources/adelaide-money-workbook';

let entries: { path: string; image: string }[];

test.beforeAll(async ({ playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL });
  const xml = await (await request.get('/sitemap.xml')).text();
  entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)]
    .map(([, url]) => ({
      path: url.match(/<loc>https:\/\/diboas\.com([^<]*)/)![1],
      image: url.match(/<image:loc>https:\/\/diboas\.com([^<]*)/)![1],
    }))
    .filter(({ path }) => !path.endsWith(WORKBOOK));
  await request.dispose();
  expect(entries.length).toBeGreaterThanOrEqual(140);
});

for (const locale of LOCALES) {
  test(`should name the page's own picture in ${locale} on every page`, async ({ request }) => {
    const pages = entries.filter(({ path }) => path.split('/')[1] === locale);
    expect(pages.length).toBeGreaterThanOrEqual(35);
    for (const { path, image } of pages) {
      const page = path.split('/').slice(2).join('/');
      const own = `/api/og/${NAMES[page] ?? page.replaceAll('/', '-')}?locale=${locale}`;
      const html = await (await request.get(path)).text();
      const meta = (name: string) =>
        html.match(new RegExp(`(?:property|name)="${name}" content="([^"]*)"`))?.[1];
      expect.soft(image, `${path} in the sitemap`).toBe(own);
      for (const name of ['og:image', 'twitter:image'])
        expect
          .soft(new URL(meta(name)!).href, `${path} ${name}`)
          .toMatch(new RegExp(`${own.replace('?', '\\?')}$`));
    }
  });
}

test('should draw a different picture for every page and for every language', async ({
  request,
}) => {
  const draw = async (address: string) => {
    const response = await request.get(address);
    expect(response.status(), address).toBe(200);
    const picture = await response.body();
    // A PNG says its size in bytes 16 to 23.
    expect([picture.readUInt32BE(16), picture.readUInt32BE(20)], address).toEqual([1200, 630]);
    return createHash('sha256').update(picture).digest('hex');
  };
  const german = entries.filter(({ path }) => /^\/de(\/|$)/.test(path)).map(({ image }) => image);
  const drawn: string[] = [];
  for (const address of german) drawn.push(await draw(address));
  expect(new Set(drawn).size).toBe(german.length);

  const talk = '/api/og/learn-ten-percent';
  const languages = await Promise.all(LOCALES.map((l) => draw(`${talk}?locale=${l}`)));
  expect(new Set(languages).size).toBe(LOCALES.length);
  // An address shared before the pictures had a language, and an unknown language: English.
  expect(await draw(talk)).toBe(languages[0]);
  expect(await draw(`${talk}?locale=xx`)).toBe(languages[0]);
  // An unknown page: the plain picture.
  expect(await draw('/api/og/not-a-page?locale=de')).toBe(await draw('/api/og/default'));
});
