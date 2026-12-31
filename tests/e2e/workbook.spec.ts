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
import { SHIPPED_TOOLS } from '../../apps/web/src/lib/tools/constants';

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
const CHALLENGE_IDS = [
  'a-little-at-a-time',
  'at-my-own-pace',
  'a-plan-to-get-there',
  'four-weeks-to-get-started',
] as const;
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
/** "One amount, different paths" (docs #480): the validated names and hashes, and the facts each button reads. */
const PAGE3 = '/tools/resources/one-amount-different-paths';
const FILES3: typeof FILES = {
  en: [
    [
      'Conversations-with-Adelaide-One-amount-different-paths-EN-Digital-Fillable.pdf',
      'b5a7f13d270bff3588e490198125072d6cb71a831b87cb9698cd8c14ff52ad6a',
    ],
    [
      'Conversations-with-Adelaide-One-amount-different-paths-EN-Print-A4.pdf',
      '371f68bd9bbd4679b8c846b34d56a0e74e57fbc8964a64418b923eb56b1b5863',
    ],
  ],
  'pt-BR': [
    [
      'Conversas-com-Adelaide-Um-dinheiro-varios-caminhos-PT-BR-Digital-Preenchivel.pdf',
      '229305452d346616f581e87884db8eb060c40dc925aa0afbefe391276cb39b32',
    ],
    [
      'Conversas-com-Adelaide-Um-dinheiro-varios-caminhos-PT-BR-Impressao-A4.pdf',
      '5a2059050629adadd65d1e8c91f4c81aa31689db5420d9eebc5a63a2dbd0c289',
    ],
  ],
  es: [
    [
      'Conversaciones-con-Adelaide-Una-cantidad-varios-caminos-ES-Digital-Rellenable.pdf',
      '9c5470cc0d9ba93464d8d38f7e660a2b4cc066b6a06593b3f8957435c88f24d8',
    ],
    [
      'Conversaciones-con-Adelaide-Una-cantidad-varios-caminos-ES-Impresion-A4.pdf',
      '3eb692db23eb8f156c2b3bffa07a0dbb23ba68c9a1eeb48790ea43908666b968',
    ],
  ],
  de: [
    [
      'Gespraeche-mit-Adelaide-Ein-Betrag-viele-Wege-DE-Digital-Ausfuellbar.pdf',
      '6d867385d94098a3234241b054a3877f2c9ed1ca311c14731ed62bd61a2788e6',
    ],
    [
      'Gespraeche-mit-Adelaide-Ein-Betrag-viele-Wege-DE-Druck-A4.pdf',
      '7ef8ab0bee482dd0bf63e2a42b90722b84afd6a758167f08c6f8175fd4e94ba4',
    ],
  ],
};
const FACTS3: typeof FACTS = {
  en: ['PDF · 124 KB · English', 'PDF · 92 KB · English'],
  'pt-BR': ['PDF · 125 KB · Português (Brasil)', 'PDF · 93 KB · Português (Brasil)'],
  es: ['PDF · 126 KB · Español', 'PDF · 93 KB · Español'],
  de: ['PDF · 125 KB · Deutsch', 'PDF · 93 KB · Deutsch'],
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Texts = any;
/** The four challenges (docs #458 to #462): the approved names and hashes, and the facts each button reads. */
const FILES_C1: typeof FILES = {
  en: [
    [
      'Challenges-with-Adelaide-A-little-at-a-time-EN-Digital-Fillable.pdf',
      'c98d6325b0d7c3a2830dc718985aec98b45090d8f897dbcdc101dcb8628dbe8b',
    ],
    [
      'Challenges-with-Adelaide-A-little-at-a-time-EN-Print-A4.pdf',
      '02b2518f312bb66a2a6de304ebe76434cd487f0055529853a6d09790ef182f24',
    ],
  ],
  'pt-BR': [
    [
      'Desafios-com-Adelaide-Um-pouco-de-cada-vez-PT-BR-Digital-Preenchivel.pdf',
      'b309b8d98c03406cc2972af09a898909dd8d464699699d64da4bdd10afe2dff2',
    ],
    [
      'Desafios-com-Adelaide-Um-pouco-de-cada-vez-PT-BR-Impressao-A4.pdf',
      'e85917f8c951b6ef87ab0f50758e694d6ca99d98aa3f3736fd9be4449e5e76d2',
    ],
  ],
  es: [
    [
      'Desafios-con-Adelaide-Poco-a-poco-ES-Digital-Rellenable.pdf',
      '791a8395b03f3274fdc12ec5a9153559379a07646458eb25a39608f5618413ae',
    ],
    [
      'Desafios-con-Adelaide-Poco-a-poco-ES-Impresion-A4.pdf',
      '15272a8720ca541d75ec7a12996249fbfaef8287b52ee4e550cabf2531a0b03a',
    ],
  ],
  de: [
    [
      'Spar-Challenges-mit-Adelaide-Schritt-fuer-Schritt-DE-Digital-Ausfuellbar.pdf',
      '9c21f181ee003973026985e34fc433b07ecd7cd188a68cdc9fbe84ced7455329',
    ],
    [
      'Spar-Challenges-mit-Adelaide-Schritt-fuer-Schritt-DE-Druck-A4.pdf',
      '5da14f8abd89e11b227d1d691ab835ff8f63f7b794f2cf151c3244373b54ea15',
    ],
  ],
};
const FACTS_C1: typeof FACTS = {
  en: ['PDF · 117 KB · English', 'PDF · 85 KB · English'],
  'pt-BR': ['PDF · 118 KB · Português (Brasil)', 'PDF · 86 KB · Português (Brasil)'],
  es: ['PDF · 118 KB · Español', 'PDF · 86 KB · Español'],
  de: ['PDF · 118 KB · Deutsch', 'PDF · 86 KB · Deutsch'],
};
const FILES_C2: typeof FILES = {
  en: [
    [
      'Challenges-with-Adelaide-At-my-own-pace-EN-Digital-Fillable.pdf',
      '19f891576e0261ee1cd74b76c01fd80232fdebaa7bb4fd287866ff76362082f2',
    ],
    [
      'Challenges-with-Adelaide-At-my-own-pace-EN-Print-A4.pdf',
      'a77ccc56fe764a39c7cbd11cffe8cad4c29bb90a38a0235472429fd4b632cc71',
    ],
  ],
  'pt-BR': [
    [
      'Desafios-com-Adelaide-No-meu-ritmo-PT-BR-Digital-Preenchivel.pdf',
      '59fbfe341e7849d8be3edb20dd3663204818d69f1345f74bd0aec51d07778497',
    ],
    [
      'Desafios-com-Adelaide-No-meu-ritmo-PT-BR-Impressao-A4.pdf',
      'dfaaefbe439d1cee628cdd4427cc12a50512abf5dc10465fded21722e9af1e12',
    ],
  ],
  es: [
    [
      'Desafios-con-Adelaide-A-mi-ritmo-ES-Digital-Rellenable.pdf',
      '7190a43e1e99b1b9386b43756857d9ce72353acc43c0e4f8fa237e0903b71e98',
    ],
    [
      'Desafios-con-Adelaide-A-mi-ritmo-ES-Impresion-A4.pdf',
      '5148d427b221e6eabc393f6fab177d0db9dd2896514163bb40922cd15289a260',
    ],
  ],
  de: [
    [
      'Spar-Challenges-mit-Adelaide-In-meinem-Tempo-DE-Digital-Ausfuellbar.pdf',
      '89f60a9de5680b2e719b3643c257ef3cc1e8d13fb19dd8da1dc9e56f32946f18',
    ],
    [
      'Spar-Challenges-mit-Adelaide-In-meinem-Tempo-DE-Druck-A4.pdf',
      '9d3623fd6dde9616aa7883ebfe7af6de94b4094c9378aaedf3a78ac706222f02',
    ],
  ],
};
const FACTS_C2: typeof FACTS = {
  en: ['PDF · 138 KB · English', 'PDF · 84 KB · English'],
  'pt-BR': ['PDF · 140 KB · Português (Brasil)', 'PDF · 84 KB · Português (Brasil)'],
  es: ['PDF · 139 KB · Español', 'PDF · 84 KB · Español'],
  de: ['PDF · 139 KB · Deutsch', 'PDF · 84 KB · Deutsch'],
};
const FILES_C3: typeof FILES = {
  en: [
    [
      'Challenges-with-Adelaide-A-plan-to-get-there-EN-Digital-Fillable.pdf',
      '7e5c63d234e1f55d1a384f6a5d991567641e500d5717ea3aed3b4cecb458cea5',
    ],
    [
      'Challenges-with-Adelaide-A-plan-to-get-there-EN-Print-A4.pdf',
      'd19841b780a5fa3ff0173180c8986a606acd3fd2eed311ae130ecf2fac4e1f49',
    ],
  ],
  'pt-BR': [
    [
      'Desafios-com-Adelaide-Um-plano-ate-la-PT-BR-Digital-Preenchivel.pdf',
      '99c61f81f797a2958ab2269783fd40da29a777f43656db8eedeeb05f49f676db',
    ],
    [
      'Desafios-com-Adelaide-Um-plano-ate-la-PT-BR-Impressao-A4.pdf',
      '930bd370dda71299a06f2f52246390880e60c23622e629ec90113afd0c75e6ec',
    ],
  ],
  es: [
    [
      'Desafios-con-Adelaide-Un-plan-para-llegar-ES-Digital-Rellenable.pdf',
      '5a4e59dad55274a283c00120db45a88d51feb4af3620d1fcfaf6799b896900d1',
    ],
    [
      'Desafios-con-Adelaide-Un-plan-para-llegar-ES-Impresion-A4.pdf',
      'd772130c22b999a7c7603411720eb10df68617d8fcf540aacb640d7d6ac5dfe6',
    ],
  ],
  de: [
    [
      'Spar-Challenges-mit-Adelaide-Ein-Plan-bis-dahin-DE-Digital-Ausfuellbar.pdf',
      '9c20fb5a211cd8d9784091d48b79a6e64b6175d0ba29e29366c4dd1405833c12',
    ],
    [
      'Spar-Challenges-mit-Adelaide-Ein-Plan-bis-dahin-DE-Druck-A4.pdf',
      '75b23d9a9cb8946070199c0ec14b9c3f9bebd29c3f908fa94aeeee4d32251dde',
    ],
  ],
};
const FACTS_C3: typeof FACTS = {
  en: ['PDF · 120 KB · English', 'PDF · 78 KB · English'],
  'pt-BR': ['PDF · 120 KB · Português (Brasil)', 'PDF · 79 KB · Português (Brasil)'],
  es: ['PDF · 121 KB · Español', 'PDF · 79 KB · Español'],
  de: ['PDF · 121 KB · Deutsch', 'PDF · 79 KB · Deutsch'],
};
const FILES_C4: typeof FILES = {
  en: [
    [
      'Challenges-with-Adelaide-Four-weeks-to-get-started-EN-Digital-Fillable.pdf',
      '86b9092471807df0831f202d197f763bd46740645352a63938cf8dfa2489fea0',
    ],
    [
      'Challenges-with-Adelaide-Four-weeks-to-get-started-EN-Print-A4.pdf',
      'd63427973646be8b7ca4a57d6c70840ea13ca170aace1053b7d25ba9cd29ecdc',
    ],
  ],
  'pt-BR': [
    [
      'Desafios-com-Adelaide-Quatro-semanas-para-comecar-PT-BR-Digital-Preenchivel.pdf',
      '78e56d42dfa4e6a7ec02ea292f585de0fd2f90b03c41c391cad92225fbfa1a63',
    ],
    [
      'Desafios-com-Adelaide-Quatro-semanas-para-comecar-PT-BR-Impressao-A4.pdf',
      'e4bc6eeeb8bfe5d74c4d61f0c408cb1d7a42f4339d4d63bb1c9a37e2497745d5',
    ],
  ],
  es: [
    [
      'Desafios-con-Adelaide-Cuatro-semanas-para-empezar-ES-Digital-Rellenable.pdf',
      '489896819b782c0493ac72675bc5ecb02c1f43792419c4c542081bedb6caf370',
    ],
    [
      'Desafios-con-Adelaide-Cuatro-semanas-para-empezar-ES-Impresion-A4.pdf',
      '76d4379fcc190ae31439a3bfe3dc84cfcd6cb7c165f651d20288fcef7eb6b624',
    ],
  ],
  de: [
    [
      'Spar-Challenges-mit-Adelaide-Vier-Wochen-fuer-den-Anfang-DE-Digital-Ausfuellbar.pdf',
      '1c2b6439ad487b799e8cd3d893dc887c8324f236670a3ab06b32c7c8055150d0',
    ],
    [
      'Spar-Challenges-mit-Adelaide-Vier-Wochen-fuer-den-Anfang-DE-Druck-A4.pdf',
      'ef96cc95058fc2f422f1ecee90551c26e144e77e0955525cbde9e74c49bf7edf',
    ],
  ],
};
const FACTS_C4: typeof FACTS = {
  en: ['PDF · 88 KB · English', 'PDF · 79 KB · English'],
  'pt-BR': ['PDF · 89 KB · Português (Brasil)', 'PDF · 79 KB · Português (Brasil)'],
  es: ['PDF · 89 KB · Español', 'PDF · 79 KB · Español'],
  de: ['PDF · 89 KB · Deutsch', 'PDF · 79 KB · Deutsch'],
};
/**
 * Every resource: each page's own texts, heading and search texts; the shared lines are the first workbook's. A
 * challenge's heading reads "title: line": the colon is for screen readers only (R2 audit).
 */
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
  {
    path: PAGE3,
    files: FILES3,
    facts: FACTS3,
    own: (t: Texts) => t.oneAmount,
    // The title ends without ?, ! or ., so the page puts a hidden ": " before the subtitle (ToolsWorkbook.tsx).
    heading: (t: Texts) => `${t.oneAmount.title}: ${t.oneAmount.subtitle}`,
    seo: (t: Texts) => t.oneAmount.seo,
  },
  {
    path: '/tools/resources/a-little-at-a-time',
    files: FILES_C1,
    facts: FACTS_C1,
    own: (t: Texts) => t.challenges['a-little-at-a-time'],
    heading: (t: Texts) =>
      `${t.challenges['a-little-at-a-time'].title}: ${t.challenges['a-little-at-a-time'].subtitle}`,
    seo: (t: Texts) => t.challenges['a-little-at-a-time'].seo,
  },
  {
    path: '/tools/resources/at-my-own-pace',
    files: FILES_C2,
    facts: FACTS_C2,
    own: (t: Texts) => t.challenges['at-my-own-pace'],
    heading: (t: Texts) =>
      `${t.challenges['at-my-own-pace'].title}: ${t.challenges['at-my-own-pace'].subtitle}`,
    seo: (t: Texts) => t.challenges['at-my-own-pace'].seo,
  },
  {
    path: '/tools/resources/a-plan-to-get-there',
    files: FILES_C3,
    facts: FACTS_C3,
    own: (t: Texts) => t.challenges['a-plan-to-get-there'],
    heading: (t: Texts) =>
      `${t.challenges['a-plan-to-get-there'].title}: ${t.challenges['a-plan-to-get-there'].subtitle}`,
    seo: (t: Texts) => t.challenges['a-plan-to-get-there'].seo,
  },
  {
    path: '/tools/resources/four-weeks-to-get-started',
    files: FILES_C4,
    facts: FACTS_C4,
    own: (t: Texts) => t.challenges['four-weeks-to-get-started'],
    heading: (t: Texts) =>
      `${t.challenges['four-weeks-to-get-started'].title}: ${t.challenges['four-weeks-to-get-started'].subtitle}`,
    seo: (t: Texts) => t.challenges['four-weeks-to-get-started'].seo,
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
        // A challenge's description is its subtitle, said once (plan L32).
        r.own(t).about ?? r.own(t).subtitle,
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
      // Nothing empty left behind (a challenge has no separate description, R2 audit).
      await expect(page.locator('article p:empty')).toHaveCount(0);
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

  test(`should show the workbook and every calculator on Money Tools in ${locale}`, async ({
    page,
  }) => {
    await open(page, `/${locale}/tools`);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('[data-section] a')).toHaveCount(SHIPPED_TOOLS.length);
    // The featured first card, then the two plain ones; one visible label, a name of its own for each link.
    const cards = page.locator('[data-section-id="tool_resources"] > ul > li');
    await expect(cards).toHaveCount(3);
    for (const [n, [path, name]] of [
      [PAGE, t.workbook.name],
      [PAGE2, t.savingSpace.title],
      [PAGE3, t.oneAmount.title],
    ].entries()) {
      const link = cards.nth(n).locator(`a[href="/${locale}${path}"]`);
      await expect(link).toHaveText(t.workbook.open);
      await expect(link).toHaveAccessibleName(`${t.workbook.open}: ${name}`);
      await expect(cards.nth(n).getByRole('heading', { level: 3 })).toHaveText(name);
    }
    // Then the challenges as one group (docs #458 to #462): the series name once, each title its own link; on the
    // Overview titles only, so the calculators stay near the top.
    const group = page.locator('#free-resources-challenges').locator('..');
    await expect(page.locator('#free-resources-challenges')).toHaveText(
      t.challenges['a-little-at-a-time'].kind
    );
    const items = group.getByRole('heading', { level: 4 }).getByRole('link');
    await expect(items).toHaveCount(4);
    for (const [n, id] of CHALLENGE_IDS.entries()) {
      await expect(items.nth(n)).toHaveAttribute('href', `/${locale}/tools/resources/${id}`);
      await expect(items.nth(n)).toHaveAccessibleName(t.challenges[id].title);
    }
    await expect(group.locator('img')).toHaveCount(0);
    // On Free resources, the full items: a small cover and the cover line each.
    await open(page, `/${locale}/tools?view=resources`);
    const full = page.locator('#free-resources-challenges').locator('..');
    await expect(full.locator('img')).toHaveCount(4);
    for (const id of CHALLENGE_IDS)
      await expect(full.getByText(t.challenges[id].subtitle, { exact: true })).toBeVisible();
    const links = views(page, locale).getByRole('link');
    expect(
      await links.evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute('href')]))
    ).toEqual([
      [t.views.overview, `/${locale}/tools`],
      [t.views.calculators, `/${locale}/tools?view=calculators`],
      [t.views.materials, `/${locale}/tools?view=resources`],
    ]);
    for (const n of [0, 1, 2]) await expectCover(page, locale, cards.nth(n).locator('img'));
  });

  test(`should fit narrow and wide screens in ${locale}`, async ({ page }) => {
    for (const route of [
      PAGE,
      PAGE2,
      PAGE3,
      '/tools/resources/four-weeks-to-get-started',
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
  test.setTimeout(150_000); // every resource page in four languages
  // The height a page gets inside Instagram; the bar is measured open, as a first-time visitor meets it.
  await page.setViewportSize({ width: 390, height: 660 });
  // Every resource: the second and third workbooks' headings are taller (the subtitle has a line of its own; German is
  // the longest).
  for (const [locale, path] of LOCALES.flatMap((l) => RESOURCES.map((r) => [l, r.path] as const))) {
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
  await expect(
    page.getByText(`${SHIPPED_TOOLS.length} calculators`, { exact: true })
  ).toBeVisible();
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
    await expect(
      page.getByText(`${SHIPPED_TOOLS.length} calculators`, { exact: true })
    ).toHaveCount(0);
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
  const { workbook, savingSpace, oneAmount } = read('en', 'tools-resources');
  for (const url of [`/en${PAGE}`, `/en${PAGE2}`, `/en${PAGE3}`, '/en/tools']) {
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
      FILES3.en[0][1],
      FILES3.en[0][0],
      workbook.about,
      savingSpace.about,
      oneAmount.about,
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
    `/es${PAGE3}`,
    `/de${PAGE3}`,
    '/de/tools/resources/a-little-at-a-time',
    '/pt-BR/tools/resources/four-weeks-to-get-started',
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
    // The third workbook (docs #480): its digital file links to Learn and Money Tools in its own language, nothing
    // else; its print file links nowhere.
    const [digital3, print3] = FILES3[locale];
    const get3 = async (name: string) =>
      (await request.get(`/assets/downloads/one-amount-different-paths/${locale}/${name}`)).body();
    const links3 = [
      ...pdfText(await get3(digital3[0])).matchAll(/\/URI\s*\((https:\/\/diboas\.com[^)]*)\)/g),
    ].map(([, uri]) => new URL(uri).pathname);
    expect(links3.sort(), digital3[0]).toEqual([`/${locale}/learn`, `/${locale}/tools`]);
    expect(pdfText(await get3(print3[0])).match(/\/URI\s*\(/g), print3[0]).toBeNull();
    for (const link of links3) links.add(link);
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
  expect(index).not.toContain('tools-resources.oneAmount');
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
  const html3 = await (await request.get(`/de${PAGE3}`)).text();
  expect(html3).not.toContain('tools-resources.oneAmount');
  for (const [name] of FILES3.de) expect(html3).toContain(`/de/${name}"`);
  for (const other of ['/en/conv', '/es/conv', '/pt-br/conv'])
    expect(html3.toLowerCase()).not.toContain(other);
});
