/**
 * SHARE-PIC-1 (register 5.1169, point 5): a shared page shows a picture of its own, in the language of the page.
 * The words on the pictures are pinned in `lib/og/__tests__/templates.test.ts`; here is what a network receives.
 */
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
/** The pages whose picture is not named like their address. */
const NAMES: Record<string, string> = { '': 'b2c', business: 'b2b' };
/** Their pictures are files, one per language (workbook.spec.ts). */
const RESOURCE_PAGES = [
  'tools/resources/adelaide-money-workbook',
  'tools/resources/where-could-this-money-come-from',
  'tools/resources/one-amount-different-paths',
  'tools/resources/a-little-at-a-time',
  'tools/resources/at-my-own-pace',
  'tools/resources/a-plan-to-get-there',
  'tools/resources/four-weeks-to-get-started',
];

let entries: { path: string; image: string }[];

test.beforeAll(async ({ playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL });
  const xml = await (await request.get('/sitemap.xml')).text();
  entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)]
    .map(([, url]) => ({
      path: url.match(/<loc>https:\/\/diboas\.com([^<]*)/)![1],
      image: url.match(/<image:loc>https:\/\/diboas\.com([^<]*)/)![1],
    }))
    .filter(({ path }) => !RESOURCE_PAGES.some((page) => path.endsWith(page)));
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
      // The words on the picture, for readers who do not see it: never the brand behind a "|".
      const words = meta('og:image:alt');
      expect.soft(words, `${path} alternative text`).toMatch(/^[^|]{3,}$/);
      expect.soft(meta('twitter:image:alt'), `${path} alternative text`).toBe(words);
    }
  });
}

for (const locale of LOCALES) {
  test(`should keep every title in the middle and whole in ${locale}`, async ({ page }) => {
    const pictures = entries.filter(({ path }) => path.split('/')[1] === locale);
    expect(pictures.length).toBeGreaterThanOrEqual(35);
    await page.goto('/robots.txt');
    for (const { image } of [...pictures, { image: '/api/og/default' }]) {
      // The first and last column with ink between the mark and the coloured line.
      const [left, right, above, letters] = await page.evaluate(async (address) => {
        const bitmap = await createImageBitmap(await (await fetch(address)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        const dark = (x: number, y: number) => data[(y * width + x) * 4] < 90;
        const mark = Array.from({ length: height }, (_, y) => dark(width / 2, y)).indexOf(true);
        let [first, last, ink] = [width, -1, 0];
        for (let y = mark + 124; y < height - 90; y++)
          for (let x = 0; x < width; x++) {
            // The coloured line, 96 wide in the middle, is no part of the title.
            const at = (y * width + x) * 4;
            if (!dark(x, y) || Math.max(data[at + 1], data[at + 2]) > 90) continue;
            first = Math.min(first, x);
            last = Math.max(last, x);
            ink++;
          }
        return [first, width - 1 - last, mark, ink];
      }, image);
      expect.soft(letters, `${image}: the title can be read`).toBeGreaterThan(3000);
      expect.soft(Math.min(left, right), `${image}: free at the sides`).toBeGreaterThanOrEqual(50);
      // All stands in the middle of the height: with less above, the end reaches the address below.
      expect.soft(above, `${image}: free above and below`).toBeGreaterThanOrEqual(100);
      expect.soft(Math.abs(left - right), `${image}: in the middle`).toBeLessThanOrEqual(40);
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
  // The plain picture counts too: a title that is not found prints only "diBoaS", with status 200.
  const drawn = [await draw('/api/og/default')];
  for (const address of german) drawn.push(await draw(address));
  expect(new Set(drawn).size).toBe(german.length + 1);

  const talk = '/api/og/learn-ten-percent';
  const languages = await Promise.all(LOCALES.map((l) => draw(`${talk}?locale=${l}`)));
  expect(new Set(languages).size).toBe(LOCALES.length);
  // An address shared before the pictures had a language, and an unknown language: English.
  expect(await draw(talk)).toBe(languages[0]);
  expect(await draw(`${talk}?locale=xx`)).toBe(languages[0]);
  // A personal picture can carry a name: search engines do not list it.
  const personal = await request.get('/api/og/share?type=waitlist&position=5&name=Ana&locale=de');
  expect(personal.status()).toBe(200);
  expect(personal.headers()['x-robots-tag']).toBe('noindex');
  // An unknown page: the plain picture.
  expect(await draw('/api/og/not-a-page?locale=de')).toBe(await draw('/api/og/default'));
});
