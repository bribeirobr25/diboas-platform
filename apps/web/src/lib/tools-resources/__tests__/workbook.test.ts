/**
 * WORKBOOK-1: the free workbook (docs #427) is the approved one, in the right language, and registered everywhere a page
 * must be. The eight sizes and SHA-256 values below are the founder's list, written here a second time on purpose: a
 * changed file, or a changed registry, fails against them.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import sitemap from '@/app/sitemap';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { SHIPPED_TOOLS } from '@/lib/tools';
import { generateWorkbookMetadata } from '../metadata';
import { RESOURCE_VARIANTS, WORKBOOK, type ResourceVariant } from '../registry';

const ROOT = path.resolve(__dirname, '../../../../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const PUBLIC = path.join(ROOT, 'apps/web/public');
const texts = (l: string, ns = 'tools-resources') =>
  JSON.parse(read(`packages/i18n/translations/${l}/${ns}.json`));

/** Docs #427 §4. */
const APPROVED: Record<SupportedLocale, Record<ResourceVariant, [number, string]>> = {
  'pt-BR': {
    digital: [512057, '0b3d96de551dea01cb65943d58dbca070bf7d1a4eb82b02d2f65b4c7fbdc6af0'],
    print: [107701, '9d90683893cff4d8c8cd4a23d1683d758e258694bfa42afd7abb206913813711'],
  },
  en: {
    digital: [573620, '219c6d8ebeba1b1b538b6bbd9462176fe5170e4c97b6c39ff7fc73350544dcbf'],
    print: [524895, 'ce9e38717cac80d825945b0628df95fe792ce5db0a677883794600804e5c3e50'],
  },
  es: {
    digital: [564143, '0a156aa23de78078dcb33b939006c3f9399dc8ec381b75393afafa872e53ef5a'],
    print: [513240, '25c2c1ee2293b78b52274474a696a4c53c796fa6a23c186410dd7e7e61d11975'],
  },
  de: {
    digital: [132975, 'da6cacf8845d211c670309f8f8ec5c28a81f9ee3171c1be8a83abb61fe18c95b'],
    print: [107360, 'c451625f833272b7143b0d214ca054c451110749894ae17ecb24181b22b4cd8e'],
  },
};
/**
 * The texts and pictures as they were read and looked at in each language. The page and its catalogue cannot confirm each
 * other: two swapped help lines, or an English one on the German page, agree with themselves. After an approved change,
 * update the value here, on purpose and only for that language.
 */
const REVIEWED: Record<SupportedLocale, { texts: string; cover: string; shareImage: string }> = {
  en: {
    texts: '9248d462869e8986007e8df193b5ceb55269e3b7807402c080207a5267117140',
    cover: 'bfcdff79d5c942978bdc0bc676508cd89670f18383b0f76f1d3c096fe3d086cd',
    shareImage: 'a90ca70fc31f12cf4b27bfa2596222a75ee1d17a6a084a801f200e38984cabc8',
  },
  'pt-BR': {
    texts: '90b8d120c2a3952e09edec6165aeac9b66837478548a928c0033dee64992015e',
    cover: '6263a3c10326afb70e2b03a0988dc7c1922162e7d9d8db2d72ac49de468adfd9',
    shareImage: '23d2a7586edf4a998ed7c13f7e1510e50f5effe0779069c5a42f0762aa275274',
  },
  es: {
    texts: '145dde5f2b07b8443df1694f054bc080c7882f3cdf24bc77301d17a643c13db2',
    cover: '8d61038dcc76000476f51e5cb74fb3c1854a320cfaf90b0c81b05057f5e4a0bd',
    shareImage: 'd851dc0eb162cb886b79f857e78d2123895d867e10905627d794f42f86e6f31b',
  },
  de: {
    texts: '306901ec8cae36d8548ea8ccfe99eb58a96ece145142b05d51a9708038cd7010',
    cover: '9c9db6901ffff7800763f05703de10428e45d624434824f75883aba8eafa5870',
    shareImage: '55c0e75e1ff8dfbe521f6abb5318b4f19b3766fd480760691da3568fd5113489',
  },
};
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
/** The words on each cover. */
const COVER: Record<SupportedLocale, string> = {
  en: 'Conversations with Adelaide: Money in everyday life',
  'pt-BR': 'Conversas com Adelaide: O dinheiro na vida da gente',
  es: 'Conversaciones con Adelaide: El dinero en nuestra vida',
  de: 'Gespräche mit Adelaide: Geld in unserem Alltag',
};

/** What a PDF holds, its compressed parts included. */
function pdfFacts(bytes: Buffer) {
  const raw = bytes.toString('latin1');
  const parts = [raw];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const end = raw.indexOf('endstream', m.index);
    try {
      parts.push(inflateSync(bytes.subarray(m.index + m[0].length, end)).toString('latin1'));
    } catch {
      // not a compressed part
    }
  }
  const count = (re: RegExp) => parts.reduce((n, p) => n + [...p.matchAll(re)].length, 0);
  return {
    pages: count(/\/Type\s*\/Page(?![A-Za-z])/g),
    fields: count(/\/FT\s*\/(Tx|Btn|Ch|Sig)\b/g),
    active: count(
      /\/S\s*\/(JavaScript|Launch|SubmitForm|ImportData)\b|\/(JS|OpenAction)(?=[\s(<[/\d])|\/AA\s*(<<|\d+ \d+ R)/g
    ),
  };
}

const every = SUPPORTED_LOCALES.flatMap((l) => RESOURCE_VARIANTS.map((v) => [l, v] as const));

describe('the eight files', () => {
  it.each(every)('should be the approved file in %s, %s', (l, v) => {
    const file = WORKBOOK.editions[l].files[v];
    const bytes = readFileSync(path.join(PUBLIC, file.href));
    expect([bytes.length, sha256(bytes)]).toEqual(APPROVED[l][v]);
    expect([file.bytes, file.sha256]).toEqual(APPROVED[l][v]);
    expect(file.href).toMatch(new RegExp(`/${l}/[a-z0-9-]+\\.pdf$`));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfFacts(bytes)).toEqual({ pages: 12, fields: v === 'digital' ? 46 : 0, active: 0 });
  });

  it('should notice an added page, field or script when a file changes', () => {
    const { href } = WORKBOOK.editions.en.files.print;
    const planted = Buffer.concat([
      readFileSync(path.join(PUBLIC, href)),
      Buffer.from(
        '<</Type /Page>><</FT /Tx>><</S /JavaScript /JS (x)>><</S /Launch >><</S /SubmitForm >><</AA 12 0 R>><</AA <<>>'
      ),
    ]);
    expect(pdfFacts(planted)).toEqual({ pages: 13, fields: 1, active: 6 });
  });

  it('should be the only files in the folder, with a cover and a share picture per language', () => {
    const base = path.dirname(path.dirname(WORKBOOK.editions.en.cover));
    const found = readdirSync(path.join(PUBLIC, base), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name !== '.DS_Store')
      .map((f) => path.join(f.parentPath, f.name).slice(PUBLIC.length));
    const known = SUPPORTED_LOCALES.flatMap((l) => {
      const { cover, shareImage, files } = WORKBOOK.editions[l];
      return [cover, shareImage, files.digital.href, files.print.href];
    });
    expect(new Set(known).size).toBe(16);
    expect(found.sort()).toEqual(known.sort());
    for (const l of SUPPORTED_LOCALES) {
      const jpeg = readFileSync(path.join(PUBLIC, WORKBOOK.editions[l].shareImage));
      expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(jpeg.length).toBeLessThan(200_000);
    }
  });
});

describe.each(SUPPORTED_LOCALES)('the texts in %s', (l) => {
  const t = texts(l);
  const all: string[] = [];
  (function walk(o: unknown) {
    if (typeof o === 'string') all.push(o);
    else Object.values(o as object).forEach(walk);
  })(t);

  it('should be the reviewed texts and pictures', () => {
    const { cover, shareImage } = WORKBOOK.editions[l];
    const file = (href: string) => sha256(readFileSync(path.join(PUBLIC, href)));
    expect({
      texts: sha256(JSON.stringify(t)),
      cover: file(cover),
      shareImage: file(shareImage),
    }).toEqual(REVIEWED[l]);
  });

  it('should carry the title of the cover and follow the house rules', () => {
    expect(t.workbook.name).toBe(COVER[l]);
    expect(t.workbook.screenReader.split('{learn}')).toHaveLength(2);
    for (const s of all) expect(s).not.toMatch(/[–—]|\s-\s|\d\s%|^\s|\s$/);
  });

  it('should publish its own search and share texts, and its own picture', async () => {
    expect(t.seo.title.length).toBeLessThanOrEqual(65);
    expect(t.seo.description.length).toBeGreaterThanOrEqual(50);
    expect(t.seo.description.length).toBeLessThanOrEqual(170);
    const meta = await generateWorkbookMetadata(l);
    expect([meta.title, meta.description]).toEqual([t.seo.title, t.seo.description]);
    const picture = `https://diboas.com${WORKBOOK.editions[l].shareImage}`;
    expect(JSON.stringify(meta.openGraph)).toContain(picture);
    expect(JSON.stringify(meta.twitter)).toContain(picture);
    expect(meta.alternates?.canonical).toBe(`https://diboas.com/${l}${WORKBOOK.path}`);
    const address = (x: string) => `https://diboas.com/${x}${WORKBOOK.path}`;
    expect(meta.alternates?.languages).toEqual({
      ...Object.fromEntries(SUPPORTED_LOCALES.map((x) => [x, address(x)])),
      'x-default': address('en'),
    });
    expect(meta.openGraph).toMatchObject({
      title: t.seo.title,
      description: t.seo.description,
      locale: l,
      images: [{ width: 1200, height: 630 }],
    });
    const entry = sitemap().find((e) => e.url === `https://diboas.com/${l}${WORKBOOK.path}`);
    expect(entry?.images).toEqual([picture]);
    expect(entry?.priority).toBe(0.8);
  });
});

describe('the registrations', () => {
  it('should be in the English fallback, llms.txt and the audits', () => {
    const { seo, workbook } = texts('en');
    const config = PAGE_SEO_CONFIG['tools/resources/adelaide-money-workbook'];
    expect([config.title, config.description]).toEqual([seo.title, seo.description]);
    const index = texts('en', 'tools-shared').landing.seo;
    expect([PAGE_SEO_CONFIG.tools.title, PAGE_SEO_CONFIG.tools.description]).toEqual([
      index.title,
      index.description,
    ]);
    expect(read('apps/web/public/llms.txt')).toContain(
      `[${workbook.name}](https://diboas.com/en${WORKBOOK.path}): `
    );
    for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
      for (const l of ['en', 'de'])
        expect(read(file), file).toContain(`http://localhost:3000/${l}${WORKBOOK.path}"`);
    for (const spec of ['pageTitles', 'breadcrumbs', 'toolsPayload'])
      expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain('/adelaide-money-workbook');
  });

  it('should not count as a calculator', () => {
    expect(SHIPPED_TOOLS).toHaveLength(11);
    expect(SHIPPED_TOOLS as readonly string[]).not.toContain(WORKBOOK.id);
  });

  it('should keep the file list out of browser code', () => {
    const src = path.join(ROOT, 'apps/web/src');
    const client = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'))
      .filter((f) => /^\s*['"]use client['"]/m.test(readFileSync(path.join(src, f), 'utf8')));
    expect(client.length).toBeGreaterThan(50);
    expect(
      client.filter((f) =>
        /^import (?!type)[^;]*tools-resources\/registry['"]/m.test(
          readFileSync(path.join(src, f), 'utf8')
        )
      )
    ).toEqual([]);
  });
});
