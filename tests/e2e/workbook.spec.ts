/**
 * Gate WORKBOOK-JOURNEY-1: the free workbooks (docs #427, #460) on the production build. A first-time visitor, without an
 * account or a cookie choice, gets the approved file in their language; the index leads there and keeps its old links.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const PAGE = '/tools/resources/adelaide-money-workbook';
const read = (locale: string, ns: string) =>
  JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, `../../packages/i18n/translations/${locale}/${ns}.json`),
      'utf8'
    )
  );
/** Docs #427 §4, and the name each reader's copy gets. */
const FILES: Record<(typeof LOCALES)[number], Array<[name: string, sha256: string]>> = {
  en: [
    [
      'conversations-with-adelaide-fillable.pdf',
      '219c6d8ebeba1b1b538b6bbd9462176fe5170e4c97b6c39ff7fc73350544dcbf',
    ],
    [
      'conversations-with-adelaide-print-a4.pdf',
      'ce9e38717cac80d825945b0628df95fe792ce5db0a677883794600804e5c3e50',
    ],
  ],
  'pt-BR': [
    [
      'conversas-com-adelaide-preencher.pdf',
      '0b3d96de551dea01cb65943d58dbca070bf7d1a4eb82b02d2f65b4c7fbdc6af0',
    ],
    [
      'conversas-com-adelaide-imprimir-a4.pdf',
      '9d90683893cff4d8c8cd4a23d1683d758e258694bfa42afd7abb206913813711',
    ],
  ],
  es: [
    [
      'conversaciones-con-adelaide-rellenar.pdf',
      '0a156aa23de78078dcb33b939006c3f9399dc8ec381b75393afafa872e53ef5a',
    ],
    [
      'conversaciones-con-adelaide-imprimir-a4.pdf',
      '25c2c1ee2293b78b52274474a696a4c53c796fa6a23c186410dd7e7e61d11975',
    ],
  ],
  de: [
    [
      'gespraeche-mit-adelaide-ausfuellen.pdf',
      'da6cacf8845d211c670309f8f8ec5c28a81f9ee3171c1be8a83abb61fe18c95b',
    ],
    [
      'gespraeche-mit-adelaide-drucken-a4.pdf',
      'c451625f833272b7143b0d214ca054c451110749894ae17ecb24181b22b4cd8e',
    ],
  ],
};
/** Written by hand: the page and its texts cannot confirm each other. */
const FACTS: Record<(typeof LOCALES)[number], [digital: string, print: string]> = {
  en: ['PDF · 574 KB · English', 'PDF · 525 KB · English'],
  'pt-BR': ['PDF · 512 KB · Português (Brasil)', 'PDF · 108 KB · Português (Brasil)'],
  es: ['PDF · 564 KB · Español', 'PDF · 513 KB · Español'],
  de: ['PDF · 133 KB · Deutsch', 'PDF · 107 KB · Deutsch'],
};
/** "Where could this money come from?" (docs #460): the approved names and hashes, and the facts each button reads. */
const PAGE2 = '/tools/resources/where-could-this-money-come-from';
const FILES2: typeof FILES = {
  en: [
    [
      'Conversations-with-Adelaide-Where-could-this-money-come-from-EN-Digital-Fillable.pdf',
      '79234ae57b43e2ca5b67c4629e3c7e7a49e17330ad27e6e17bf86b417cea6b93',
    ],
    [
      'Conversations-with-Adelaide-Where-could-this-money-come-from-EN-Print-A4.pdf',
      '0447f209a0c459a830fef321fe7a630bc0824f959d54119eec1d0a8451705ee1',
    ],
  ],
  'pt-BR': [
    [
      'Conversas-com-Adelaide-De-onde-pode-vir-esse-dinheiro-PT-BR-Digital-Preenchivel.pdf',
      '27f581cf1facb90072adafcfd83ab250c3d3db9a458c1841d1ca65e56339013b',
    ],
    [
      'Conversas-com-Adelaide-De-onde-pode-vir-esse-dinheiro-PT-BR-Impressao-A4.pdf',
      'ff495daa4a03db6eb624f195cda8fd13c55b1925fd349266de095aabe171c4ff',
    ],
  ],
  es: [
    [
      'Conversaciones-con-Adelaide-De-donde-podria-salir-ese-dinero-ES-Digital-Rellenable.pdf',
      '625fcca22f1fc14cc8cbecb9b0baedd588428603c22a4e5c7220870e50cca79a',
    ],
    [
      'Conversaciones-con-Adelaide-De-donde-podria-salir-ese-dinero-ES-Impresion-A4.pdf',
      '03ec6cb5c9c583c84485e6a4fbb2430af14d0904ea44ba5d54bc4db8408e0f20',
    ],
  ],
  de: [
    [
      'Gespraeche-mit-Adelaide-Woher-koennte-das-Geld-kommen-DE-Digital-Ausfuellbar.pdf',
      'b912668b5a6f839cdc8bd458d7a6b185d6d1e7c897901e36bd4b5420aff24755',
    ],
    [
      'Gespraeche-mit-Adelaide-Woher-koennte-das-Geld-kommen-DE-Druck-A4.pdf',
      'de48c87ceeedb0cef6d1ee37d2e7167fde84ae58cca3148677d5a0f365bb5c25',
    ],
  ],
};
const FACTS2: typeof FACTS = {
  en: ['PDF · 108 KB · English', 'PDF · 92 KB · English'],
  'pt-BR': ['PDF · 109 KB · Português (Brasil)', 'PDF · 93 KB · Português (Brasil)'],
  es: ['PDF · 110 KB · Español', 'PDF · 93 KB · Español'],
  de: ['PDF · 110 KB · Deutsch', 'PDF · 93 KB · Deutsch'],
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Texts = any;
/** Both workbooks: each page's own texts, heading and search texts; the shared lines are the first one's. */
const RESOURCES = [
  {
    path: PAGE,
    files: FILES,
    facts: FACTS,
    own: (t: Texts) => t.workbook,
    heading: (t: Texts) => t.workbook.name as string,
    seo: (t: Texts) => t.seo,
  },
  {
    path: PAGE2,
    files: FILES2,
    facts: FACTS2,
    own: (t: Texts) => t.savingSpace,
    heading: (t: Texts) => `${t.savingSpace.title} ${t.savingSpace.subtitle}`,
    seo: (t: Texts) => t.savingSpace.seo,
  },
] as const;
const expectCover = async (
  page: Page,
  locale: string,
  cover = page.locator('article img[src*="cover"]')
) => {
  await expect(cover).toHaveAttribute(
    'src',
    new RegExp(encodeURIComponent(`/${locale}/cover.avif`))
  );
  await cover.scrollIntoViewIfNeeded();
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
};
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
/**
 * Opens a page and waits for its real content: measured before it is shown, everything is 0 wide, so nothing would ever
 * be cut.
 */
const open = async (page: Page, url: string) => {
  const response = await page.goto(url);
  await settled(page);
  await expect(page.locator('article h1')).toBeVisible();
  return response;
};
/** The PDF's own text, its compressed parts opened. */
const pdfText = (pdf: Buffer) => {
  const raw = pdf.toString('latin1');
  const parts = [raw];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    try {
      const end = raw.indexOf('endstream', m.index);
      parts.push(inflateSync(pdf.subarray(m.index + m[0].length, end)).toString('latin1'));
    } catch {
      // not a compressed part
    }
  }
  return parts.join('\n');
};
const views = (page: Page, locale: string) =>
  page.getByRole('navigation', { name: read(locale, 'tools-resources').views.name });

for (const r of RESOURCES)
  for (const locale of LOCALES) {
    const t = read(locale, 'tools-resources');

    test(`should give a first-time visitor both files in ${locale}, ${r.path}`, async ({
      page,
      request,
    }) => {
      await open(page, `/${locale}${r.path}`);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(r.heading(t));
      await expect(page.locator('main')).toHaveCount(1);
      for (const [i, variant] of (['digital', 'print'] as const).entries()) {
        const link = page.getByRole('link', { name: t.workbook[variant].action, exact: true });
        // Pressed from the keyboard: the cookie question may still be open, and must not be needed.
        await link.focus();
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.keyboard.press('Enter'),
        ]);
        const [name, hash] = r.files[locale][i];
        expect(download.suggestedFilename()).toBe(name);
        expect(sha(fs.readFileSync(await download.path()))).toBe(hash);

        const res = await request.get((await link.getAttribute('href'))!);
        expect(res.status()).toBe(200);
        expect(res.headers()['content-type']).toBe('application/pdf');
        expect(res.headers()['x-robots-tag']).toBe('noindex');
        expect(res.headers()['cache-control']).toBe('public, max-age=3600');
        expect(res.headers()['content-disposition']).toBeUndefined();
        expect(sha(await res.body())).toBe(hash);
      }
    });

    test(`should say everything a reader needs, on the right button, in ${locale}, ${r.path}`, async ({
      page,
    }) => {
      await open(page, `/${locale}${r.path}`);
      const w = t.workbook;
      for (const [i, variant] of (['digital', 'print'] as const).entries()) {
        const link = page.locator('a[download]').nth(i);
        await expect(link).toHaveAccessibleName(w[variant].action);
        // The note on screen readers is part of each button's description (docs #456, LUX-13).
        const note = w.screenReader.replace(
          '{learn}',
          read(locale, 'common').navigation.landing.learn
        );
        await expect(link).toHaveAccessibleDescription(
          `${r.facts[locale][i]} ${w[variant].help} ${note}`
        );
        await expect(link).toHaveAttribute('href', new RegExp(`/${r.files[locale][i][0]}$`));
      }
      for (const text of [
        r.own(t).about,
        r.own(t).badge,
        w.choose,
        w.inApp,
        w.free,
        w.personalUse,
        w.education,
      ])
        await expect(page.locator('article')).toContainText(text);
      await expect(page.locator(`article a[href="/${locale}/learn"]`)).toHaveText(
        read(locale, 'common').navigation.landing.learn
      );
      await expect(page.locator(`article a[href="/${locale}/tools"]`)).toHaveText(w.back);
      // The compact closing: one disclosure after the buttons, closed, opened from the keyboard; the education line
      // stays in view.
      const help = page.locator('article details');
      await expect(help).toHaveCount(1);
      await expect(help).not.toHaveAttribute('open', /.*/);
      await expect(help.locator('summary')).toHaveText(w.helpLabel);
      await expect(page.getByText(w.education, { exact: true })).toBeVisible();
      await help.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(help).toHaveAttribute('open', /.*/);
      for (const text of [w.inApp, `${w.free} ${w.personalUse}`])
        await expect(help.getByText(text, { exact: true })).toBeVisible();
      await expect(help.locator(`a[href="/${locale}/learn"]`)).toBeVisible();
      await expectCover(page, locale);

      // Reached with the Tab key alone.
      const first = page.locator('a[download]').first();
      const focused = () => first.evaluate((el) => el === document.activeElement);
      for (let i = 0; i < 40 && !(await focused()); i += 1) await page.keyboard.press('Tab');
      await expect(first).toBeFocused();
    });

    test(`should share in the reader's language, with a picture that opens, in ${locale}, ${r.path}`, async ({
      page,
      request,
    }) => {
      const res = await open(page, `/${locale}${r.path}`);
      expect(res?.headers()['x-robots-tag'] ?? '').not.toContain('noindex');
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
      const meta = (p: string) => page.locator(`meta[property="${p}"]`).getAttribute('content');
      expect(await meta('og:title')).toBe(r.seo(t).title);
      expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
        `https://diboas.com/${locale}${r.path}`
      );
      const crumbs = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')]
          .flatMap((s) => JSON.parse(s.textContent ?? 'null'))
          .filter((o) => o?.['@type'] === 'BreadcrumbList')
          .map((o) => JSON.stringify(o.itemListElement[1]))
      );
      expect(crumbs).toHaveLength(1);
      expect(crumbs[0]).toContain(`/${locale}/tools"`);
      const picture = new URL((await meta('og:image'))!).pathname;
      expect(picture).toContain(`/${locale}/`);
      const jpeg = await request.get(picture);
      expect(jpeg.headers()['content-type']).toBe('image/jpeg');
      expect(jpeg.headers()['x-robots-tag']).toBeUndefined();
      expect(jpeg.headers()['cache-control']).toBe('public, max-age=3600');
      const size = await page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }, picture);
      expect(size).toEqual([1200, 630]);
    });
  }

for (const locale of LOCALES) {
  const t = read(locale, 'tools-resources');

  test(`should show the workbook and all eleven calculators on Money Tools in ${locale}`, async ({
    page,
  }) => {
    await open(page, `/${locale}/tools`);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('[data-section] a')).toHaveCount(11);
    // The featured first card, then the second; one visible label, a name of its own for each link.
    const cards = page.locator('[data-section-id="tool_resources"] li');
    await expect(cards).toHaveCount(2);
    for (const [n, [path, name]] of [
      [PAGE, t.workbook.name],
      [PAGE2, t.savingSpace.title],
    ].entries()) {
      const link = cards.nth(n).locator(`a[href="/${locale}${path}"]`);
      await expect(link).toHaveText(t.workbook.open);
      await expect(link).toHaveAccessibleName(`${t.workbook.open}: ${name}`);
      await expect(cards.nth(n).getByRole('heading', { level: 3 })).toHaveText(name);
    }
    const links = views(page, locale).getByRole('link');
    expect(
      await links.evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute('href')]))
    ).toEqual([
      [t.views.overview, `/${locale}/tools`],
      [t.views.calculators, `/${locale}/tools?view=calculators`],
      [t.views.materials, `/${locale}/tools?view=resources`],
    ]);
    for (const n of [0, 1]) await expectCover(page, locale, cards.nth(n).locator('img'));
  });

  test(`should fit narrow and wide screens in ${locale}`, async ({ page }) => {
    for (const route of [
      PAGE,
      PAGE2,
      '/tools',
      '/tools?view=calculators',
      '/tools?view=resources',
    ]) {
      await open(page, `/${locale}${route}`);
      // 640 is a 1280 screen at 200% zoom.
      for (const width of [320, 390, 640, 768, 1440]) {
        await page.setViewportSize({ width, height: 812 });
        const cut = await page.evaluate(() =>
          [...document.querySelectorAll('article *')]
            .filter((el) => {
              const box = el.getBoundingClientRect();
              return box.width > 1 && (box.right > innerWidth + 1 || box.left < -1);
            })
            .filter((el) => !el.closest('[data-hero], [aria-hidden="true"], canvas'))
            .map((el) => `${el.tagName}.${el.className}`)
        );
        expect(cut, `${route} at ${width}`).toEqual([]);
        const wider = await page.evaluate(() =>
          [...document.querySelectorAll('article :is(h1, h2, h3, p, a, li)')]
            .filter((el) => getComputedStyle(el).display !== 'inline')
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => `${el.tagName} ${el.textContent}`)
        );
        expect(wider, `${route} at ${width}`).toEqual([]);
        const small = await page.evaluate(() =>
          [...document.querySelectorAll('article a')]
            .filter((a) => getComputedStyle(a).display !== 'inline')
            .filter((a) => a.getBoundingClientRect().height < 24)
            .map((a) => a.textContent)
        );
        expect(small, `${route} at ${width}`).toEqual([]);
      }
    }
  });
}

test('should show the first download button above the open cookie bar on a short phone screen', async ({
  page,
}) => {
  // The height a page gets inside Instagram; the bar is measured open, as a first-time visitor meets it.
  await page.setViewportSize({ width: 390, height: 660 });
  // Both workbooks: the second's heading is taller (its subtitle has a line of its own; German is the longest).
  for (const [locale, path] of LOCALES.flatMap((l) => [PAGE, PAGE2].map((p) => [l, p] as const))) {
    await open(page, `/${locale}${path}`);
    const bar = page.getByRole('dialog');
    await expect(bar).toBeVisible();
    await expect
      .poll(async () => {
        const link = (await page.locator('a[download]').first().boundingBox())!;
        return (await bar.boundingBox())!.y - (link.y + link.height);
      }, `${locale} ${path}`)
      .toBeGreaterThanOrEqual(0);
  }
});

test('should switch the three views by link, back and forward', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 660 });
  const t = read('en', 'tools-resources');
  const current = () => views(page, 'en').locator('[aria-current="page"]');
  const workbook = page.getByRole('link', {
    name: `${t.workbook.open}: ${t.workbook.name}`,
    exact: true,
  });
  const calculators = page.locator('[data-section]');

  await open(page, '/en/tools');
  await expect(current()).toHaveText(t.views.overview);
  await expect(workbook).toHaveAttribute('href', `/en${PAGE}`);
  await expect(calculators).toHaveCount(5);

  // Scrolled down first: since the strip left (docs #456), the views can sit on the first screen, where a click needs no
  // scroll and "not at the top" would prove nothing.
  await page.evaluate(() => window.scrollTo(0, 240));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await views(page, 'en').getByRole('link', { name: t.views.calculators }).click();
  await expect(current()).toHaveText(t.views.calculators);
  await expect(workbook).toHaveCount(0);
  await expect(calculators).toHaveCount(5);
  await expect(page.getByText('11 calculators', { exact: true })).toBeVisible();
  // The reader stays where the views are; the page does not jump back to its top.
  expect(await page.evaluate(() => window.scrollY)).toBe(before);

  await views(page, 'en').getByRole('link', { name: t.views.materials }).click();
  await expect(current()).toHaveText(t.views.materials);
  await expect(calculators).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://diboas.com/en/tools'
  );

  await page.goBack();
  await expect(current()).toHaveText(t.views.calculators);
  await page.goForward();
  await expect(current()).toHaveText(t.views.materials);
  await workbook.click();
  await expect(page).toHaveURL(new RegExp(`/en${PAGE}$`));
  await page.getByRole('link', { name: t.workbook.back }).click();
  await expect(page).toHaveURL(/\/en\/tools$/);
});

test('should keep the old business link, and treat an unknown view as the overview', async ({
  page,
}) => {
  const { filterChip } = read('en', 'tools-shared').landing;
  const t = read('en', 'tools-resources');
  for (const query of [
    '?for=business',
    '?for=business&view=calculators',
    '?for=business&view=resources',
  ]) {
    await open(page, `/en/tools${query}`);
    await expect(page.locator('[data-section]')).toHaveCount(1);
    await expect(page.locator('[data-section="business"]')).toBeVisible();
    await expect(page.getByRole('link', { name: t.workbook.open })).toHaveCount(0);
    await expect(page.getByText('11 calculators', { exact: true })).toHaveCount(0);
    const chips = page.getByRole('navigation', { name: filterChip.ariaLabel });
    await expect(chips.locator('[aria-current="page"]')).toHaveText(filterChip.business);
    await expect(chips.getByRole('link', { name: filterChip.business })).toHaveAttribute(
      'href',
      '/en/tools?for=business'
    );
  }
  await page.getByRole('link', { name: filterChip.all, exact: true }).click();
  await expect(page).toHaveURL(/\/en\/tools\?view=calculators$/);
  await expect(page.locator('[data-section]')).toHaveCount(5);

  await open(page, '/en/tools?view=nothing');
  await expect(views(page, 'en').locator('[aria-current="page"]')).toHaveText(t.views.overview);
});

test('should keep the view, and the business filter, when the reader changes the language', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const query of ['view=calculators', 'view=resources', 'for=business']) {
    await open(page, `/en/tools?${query}`);
    await page
      .getByRole('button', { name: read('en', 'common').accessibility.toggleLanguage })
      .first() // the header's; the footer has one too
      .click();
    await page.getByRole('menuitem', { name: 'Deutsch' }).click();
    await expect(page).toHaveURL(new RegExp(`/de/tools\\?${query}$`));
    const { calculators, materials } = read('de', 'tools-resources').views;
    await expect(views(page, 'de').locator('[aria-current="page"]')).toHaveText(
      query === 'view=resources' ? materials : calculators
    );
  }
});

test('should keep the file list and the texts of the workbook out of the scripts', async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on('response', async (res) => {
    if (res.request().resourceType() === 'script') scripts.push(await res.text().catch(() => ''));
  });
  const { workbook, savingSpace } = read('en', 'tools-resources');
  for (const url of [`/en${PAGE}`, `/en${PAGE2}`, '/en/tools']) {
    scripts.length = 0;
    await open(page, url);
    await page.waitForLoadState('networkidle');
    const code = scripts.join('\n');
    expect(code.length).toBeGreaterThan(100_000);
    for (const text of [
      FILES.en[0][1],
      FILES.en[0][0],
      FILES2.en[0][1],
      FILES2.en[0][0],
      workbook.about,
      savingSpace.about,
      workbook.education,
    ])
      expect(code.includes(text), `${url}: ${text}`).toBe(false);
  }
});

test('should pass the accessibility check on the page and the three views', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const url of [
    `/pt-BR${PAGE}`,
    `/de${PAGE}`,
    `/es${PAGE2}`,
    `/de${PAGE2}`,
    '/en/tools',
    '/de/tools?view=calculators',
    '/es/tools?view=resources',
  ]) {
    await open(page, url);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .include('article')
      .analyze();
    expect(
      violations.map((v) => `${url} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)
    ).toEqual([]);
  }
});

test('should find every page the files link to, because saved and printed copies cannot be corrected', async ({
  request,
}) => {
  for (const locale of LOCALES) {
    const links = new Set<string>();
    for (const [name] of FILES[locale]) {
      const pdf = await (
        await request.get(`/assets/downloads/adelaide-money-workbook/${locale}/${name}`)
      ).body();
      for (const [, uri] of pdfText(pdf).matchAll(/\/URI\s*\((https:\/\/diboas\.com[^)]*)\)/g))
        links.add(new URL(uri).pathname);
    }
    expect(links.size, locale).toBe(11);
    // The second workbook's files link nowhere: text only (checked on every file).
    for (const [name] of FILES2[locale]) {
      const pdf = await (
        await request.get(`/assets/downloads/where-could-this-money-come-from/${locale}/${name}`)
      ).body();
      expect(pdfText(pdf).match(/\/URI\s*\(/g), name).toBeNull();
    }
    for (const link of links) {
      expect(link.startsWith(`/${locale}/`), link).toBe(true);
      expect((await request.get(link)).status(), link).toBe(200);
    }
  }
});

test('should carry the links to its own language only in the page the server sends', async ({
  request,
}) => {
  // Nor does the index carry them in its data.
  const index = await (await request.get('/de/tools')).text();
  expect(index).not.toContain('tools-resources.workbook');
  expect(index).not.toContain('tools-resources.savingSpace');
  const html = await (await request.get(`/de${PAGE}`)).text();
  expect(html).not.toContain('tools-resources.workbook'); // no catalogue in the page's data
  for (const [name] of FILES.de) expect(html).toContain(`/de/${name}"`);
  // Case-insensitive: the second workbook's file names begin with a capital.
  for (const other of ['/en/conv', '/es/conv', '/pt-BR/conv'])
    expect(html.toLowerCase()).not.toContain(other.toLowerCase());
  const html2 = await (await request.get(`/de${PAGE2}`)).text();
  expect(html2).not.toContain('tools-resources.savingSpace');
  for (const [name] of FILES2.de) expect(html2).toContain(`/de/${name}"`);
  for (const other of ['/en/conv', '/es/conv', '/pt-BR/conv'])
    expect(html2.toLowerCase()).not.toContain(other);
});
