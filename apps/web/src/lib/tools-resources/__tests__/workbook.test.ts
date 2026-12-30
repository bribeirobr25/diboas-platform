/**
 * WORKBOOK-1: each free workbook (docs #427, #460) is the approved one, in the right language, and registered everywhere
 * a page must be. The sizes and SHA-256 values below are the founder's lists, written here a second time on purpose: a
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
import { generateResourceMetadata } from '../metadata';
import {
  RESOURCES,
  RESOURCE_VARIANTS,
  SAVING_SPACE_WORKBOOK,
  WORKBOOK,
  type Resource,
  type ResourceVariant,
} from '../registry';
import { resourceHeading } from '../texts';

const ROOT = path.resolve(__dirname, '../../../../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const PUBLIC = path.join(ROOT, 'apps/web/public');
const texts = (l: string, ns = 'tools-resources') =>
  JSON.parse(read(`packages/i18n/translations/${l}/${ns}.json`));

type Approved = Record<SupportedLocale, Record<ResourceVariant, [number, string]>>;
/** Docs #427 §4. */
const APPROVED_W1: Approved = {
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
/** Docs #460 (the CH-01 registry of the challenges' shared spec). */
const APPROVED_W2: Approved = {
  en: {
    digital: [108378, '79234ae57b43e2ca5b67c4629e3c7e7a49e17330ad27e6e17bf86b417cea6b93'],
    print: [91995, '0447f209a0c459a830fef321fe7a630bc0824f959d54119eec1d0a8451705ee1'],
  },
  'pt-BR': {
    digital: [109374, '27f581cf1facb90072adafcfd83ab250c3d3db9a458c1841d1ca65e56339013b'],
    print: [92960, 'ff495daa4a03db6eb624f195cda8fd13c55b1925fd349266de095aabe171c4ff'],
  },
  es: {
    digital: [109669, '625fcca22f1fc14cc8cbecb9b0baedd588428603c22a4e5c7220870e50cca79a'],
    print: [93254, '03ec6cb5c9c583c84485e6a4fbb2430af14d0904ea44ba5d54bc4db8408e0f20'],
  },
  de: {
    digital: [109866, 'b912668b5a6f839cdc8bd458d7a6b185d6d1e7c897901e36bd4b5420aff24755'],
    print: [93329, 'de48c87ceeedb0cef6d1ee37d2e7167fde84ae58cca3148677d5a0f365bb5c25'],
  },
};
const APPROVED: Record<Resource['id'], Approved> = {
  'adelaide-money-workbook': APPROVED_W1,
  'where-could-this-money-come-from': APPROVED_W2,
};
/**
 * The texts, block by block, and the pictures as they were read and looked at in each language. The page and its
 * catalogue cannot confirm each other: two swapped help lines, or an English one on the German page, agree with
 * themselves. Per block, so a second workbook's texts leave the first one's fingerprints as they were (docs #460: the
 * first workbook's four blocks keep the values they had on main). After an approved change, update the value here, on
 * purpose and only for that block and language.
 */
const REVIEWED_TEXTS: Record<SupportedLocale, Record<string, string>> = {
  en: {
    seo: '243e59333172cf15f1e9572cce73473a789c8095c0659a2753b6deaa19c97d37',
    views: '31375bb3298748051946192eb842dd93dab75fb8986d3fed8ff00e3100a9ff71',
    intro: '84bfa71ae582c21b9832eeb3d68d94635b8618b608fd0a5d5b4e3bca335df8db',
    workbook: '599913b2971de6dba1b602a3c66e3b18de694edd0b0edc0df22f8dad47be4f41',
    savingSpace: '57816b604dd056c4a6bf7488f84c4a83ec4c1a928721e44cfc150027afbf31f6',
  },
  'pt-BR': {
    seo: '1b1896d9a52fc2b86d42cd5068f614500d8fe189ad6ca876b4a6823688a8a45e',
    views: '397ea3211e02a674bd4283d38e4333765533333b6d5f2c8a8f167855386da629',
    intro: '4350547199c54829dc177cab6bbba9928f724ceca83d020d9220262b72930b0c',
    workbook: 'ee947f9e4fe0f051acf9fc1aeecf77d1d09689dc5a9fca4e322ddb2d6af824d4',
    savingSpace: '12784d00f3886ca3c46525dae2e877f903a5741db22044835ffcd55615d471e7',
  },
  es: {
    seo: '4e8635d28bd99e64e37af41a862a533e8fb526a9ec4e1852a739403ed81a9b61',
    views: 'd85e45aa8365ba8cf47a1f0a9be674fe94c8fdb7979f6aedd25954d0508b00a8',
    intro: 'e4cf9e8f2452bfeb00c52acfb16ab728b48458023b77d3a33f2e94193e415e35',
    workbook: 'cfecff57cb9262bb377fead0772a04a6dad5cd548ca4dd4b2d42e4b30ff00632',
    savingSpace: 'dc3d7b448221dbf2837855a01a54d0528708748d62fdb6791a3c7cb5fbbd8ae0',
  },
  de: {
    seo: 'ae0a2d2be7b6c0c98e13ed48c0a9879ae5b30049d38c18338d22bb782871c1b8',
    views: '7dc2e40743883d2b17b701110f7d73bd21558dce4030190baad3001697e344a6',
    intro: 'd11b9c2604bf004433cbbb6bd3b9267bffc2b99aa69dea44aec67ececfc413a3',
    workbook: 'a6b4c350030ed35342882d80734c5dacf3bace9a1c94089ecc7c0701fea0623c',
    savingSpace: '3cce2db55b93ba14fecbb6bfb15b82de2f950ec55e4cbbdc1e91f020b8109208',
  },
};
const REVIEWED_PICTURES: Record<
  Resource['id'],
  Record<SupportedLocale, { cover: string; shareImage: string }>
> = {
  'adelaide-money-workbook': {
    en: {
      cover: 'bfcdff79d5c942978bdc0bc676508cd89670f18383b0f76f1d3c096fe3d086cd',
      shareImage: 'a90ca70fc31f12cf4b27bfa2596222a75ee1d17a6a084a801f200e38984cabc8',
    },
    'pt-BR': {
      cover: '6263a3c10326afb70e2b03a0988dc7c1922162e7d9d8db2d72ac49de468adfd9',
      shareImage: '23d2a7586edf4a998ed7c13f7e1510e50f5effe0779069c5a42f0762aa275274',
    },
    es: {
      cover: '8d61038dcc76000476f51e5cb74fb3c1854a320cfaf90b0c81b05057f5e4a0bd',
      shareImage: 'd851dc0eb162cb886b79f857e78d2123895d867e10905627d794f42f86e6f31b',
    },
    de: {
      cover: '9c9db6901ffff7800763f05703de10428e45d624434824f75883aba8eafa5870',
      shareImage: '55c0e75e1ff8dfbe521f6abb5318b4f19b3766fd480760691da3568fd5113489',
    },
  },
  'where-could-this-money-come-from': {
    en: {
      cover: '533d09bec7eba5cb9b8e74a4cb0cc4f5792697d4619d502a9996fd7e95ecdc8f',
      shareImage: 'a1f9fcba5047ccccfc231066b092fdc88d8e7e861154434c68da00bfb4d113e5',
    },
    'pt-BR': {
      cover: 'e2ab9848389b121253aee64b550c3ded8cf72ebcf24485099d0de04393a3458d',
      shareImage: '5106a9345c74c0213892878f086c7d243b55beeb85f59674462cee0e18ab9e2f',
    },
    es: {
      cover: 'f3a2536b6767ebb860cd9efb71faa456c189a8eebb5530e251531d40747d4593',
      shareImage: 'f01277d341113a85116e3bee18e8ff87584e3dc1fe12a7992288dfdb5a97050b',
    },
    de: {
      cover: '93b6fdf1240c0e236f324512d3bf158ff59cb95df34ad233cf0493e4cf7fee0b',
      shareImage: 'edb336c6f52dc71f2091d73d835a781e22d02865396a43e800d6d771e422ca01',
    },
  },
};
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
/** The words on each cover: title and subtitle, as approved (docs #427, #460). */
const COVER: Record<Resource['id'], Record<SupportedLocale, [string, string]>> = {
  'adelaide-money-workbook': {
    en: ['Conversations with Adelaide', 'Money in everyday life'],
    'pt-BR': ['Conversas com Adelaide', 'O dinheiro na vida da gente'],
    es: ['Conversaciones con Adelaide', 'El dinero en nuestra vida'],
    de: ['Gespräche mit Adelaide', 'Geld in unserem Alltag'],
  },
  'where-could-this-money-come-from': {
    en: [
      'Where could this money come from?',
      'Small choices without giving up the things you enjoy.',
    ],
    'pt-BR': [
      'De onde pode vir esse dinheiro?',
      'Pequenas escolhas, sem deixar de aproveitar a vida.',
    ],
    es: [
      '¿De dónde podría salir ese dinero?',
      'Pequeñas decisiones sin dejar de disfrutar de la vida.',
    ],
    de: [
      'Woher könnte das Geld kommen?',
      'Kleine Entscheidungen, ohne auf die schönen Dinge im Leben zu verzichten.',
    ],
  },
};
/** The #460 short description, approved word for word. */
const ABOUT_W2: Record<SupportedLocale, string> = {
  en: 'A workbook of conversations and simple comparisons to see whether small changes could make room for saving without giving up what matters.',
  'pt-BR':
    'Um caderno de conversas e contas simples pra descobrir se pequenas mudanças podem abrir espaço para guardar, sem deixar de lado o que importa.',
  es: 'Un cuaderno de conversaciones y comparaciones sencillas para descubrir si pequeños cambios pueden abrir espacio para ahorrar sin renunciar a lo que importa.',
  de: 'Ein Arbeitsheft mit Gesprächen und einfachen Vergleichen: Entdecke, ob kleine Veränderungen Spielraum zum Sparen schaffen, ohne auf Wichtiges zu verzichten.',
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
      /\/S\s*\/(JavaScript|Launch|SubmitForm|ImportData)(?=[\s()<>[\]{}/%])|\/(JS|OpenAction)(?=[\s()<>[\]{}/%])|\/AA\s*(<<|\d+ \d+ R)/g
    ),
  };
}

const every = RESOURCES.flatMap((r) =>
  SUPPORTED_LOCALES.flatMap((l) => RESOURCE_VARIANTS.map((v) => [r.id, l, v, r] as const))
);

describe('the files', () => {
  it.each(every)('should be the approved file: %s, %s, %s', (id, l, v, r) => {
    const file = r.editions[l].files[v];
    const bytes = readFileSync(path.join(PUBLIC, file.href));
    expect([bytes.length, sha256(bytes)]).toEqual(APPROVED[id][l][v]);
    expect([file.bytes, file.sha256]).toEqual(APPROVED[id][l][v]);
    expect(file.href).toMatch(new RegExp(`^/assets/downloads/${id}/${l}/[A-Za-z0-9-]+\\.pdf$`));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfFacts(bytes)).toEqual({
      pages: r.pages,
      fields: v === 'digital' ? r.fields : 0,
      active: 0,
    });
  });

  it('should keep the first workbook as it was', () => {
    expect([WORKBOOK.pages, WORKBOOK.fields]).toEqual([12, 46]);
    expect([SAVING_SPACE_WORKBOOK.pages, SAVING_SPACE_WORKBOOK.fields]).toEqual([10, 19]);
    expect(WORKBOOK.editions.en.files.digital.href).toBe(
      '/assets/downloads/adelaide-money-workbook/en/conversations-with-adelaide-fillable.pdf'
    );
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

  it('should read a name only where it ends, not inside encoded data', () => {
    // The English #460 files carry the bytes "/JS3K" inside an encoded picture: another name, not a script key.
    const facts = (text: string) => pdfFacts(Buffer.from(text));
    expect(facts('Jr`W/JS3Kr-*>ril /OpenActionX /S /JavaScriptish').active).toBe(0);
    expect(
      facts('<</JS (x)>> <</JS<414243>>> <</JS/Name>> <</JS 12 0 R>> <</OpenAction[3 0 R]>>').active
    ).toBe(5);
  });

  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should be the only files in the folder of %s, with a cover and a share picture per language',
    (id, r) => {
      const base = `/assets/downloads/${id}`;
      const found = readdirSync(path.join(PUBLIC, base), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== '.DS_Store')
        .map((f) => path.join(f.parentPath, f.name).slice(PUBLIC.length));
      const known = SUPPORTED_LOCALES.flatMap((l) => {
        const { cover, shareImage, files } = r.editions[l];
        return [cover, shareImage, files.digital.href, files.print.href];
      });
      expect(new Set(known).size).toBe(16);
      expect(found.sort()).toEqual(known.sort());
      for (const l of SUPPORTED_LOCALES) {
        const jpeg = readFileSync(path.join(PUBLIC, r.editions[l].shareImage));
        expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
        expect(jpeg.length).toBeLessThan(200_000);
        expect(readFileSync(path.join(PUBLIC, r.editions[l].cover)).length).toBeLessThan(80_000);
      }
    }
  );
});

describe.each(SUPPORTED_LOCALES)('the texts in %s', (l) => {
  const t = texts(l);
  const all: string[] = [];
  (function walk(o: unknown) {
    if (typeof o === 'string') all.push(o);
    else Object.values(o as object).forEach(walk);
  })(t);

  const flat: Record<string, string> = {};
  (function flatten(o: object, prefix: string) {
    for (const [k, v] of Object.entries(o))
      if (typeof v === 'string') flat[`${prefix}${k}`] = v;
      else flatten(v, `${prefix}${k}.`);
  })(t, 'tools-resources.');

  it('should be the reviewed texts, block by block, and the reviewed pictures', () => {
    const blocks = Object.fromEntries(
      Object.entries(t).map(([k, v]) => [k, sha256(JSON.stringify(v))])
    );
    expect(blocks).toEqual(REVIEWED_TEXTS[l]);
    const file = (href: string) => sha256(readFileSync(path.join(PUBLIC, href)));
    for (const r of RESOURCES)
      expect(
        { cover: file(r.editions[l].cover), shareImage: file(r.editions[l].shareImage) },
        r.id
      ).toEqual(REVIEWED_PICTURES[r.id][l]);
  });

  it('should carry the title of each cover and follow the house rules', () => {
    for (const r of RESOURCES) {
      const { title, subtitle } = resourceHeading(r, flat);
      expect([title, subtitle], r.id).toEqual(COVER[r.id][l]);
    }
    expect(t.savingSpace.about).toBe(ABOUT_W2[l]);
    expect(t.workbook.screenReader.split('{learn}')).toHaveLength(2);
    for (const s of all) expect(s).not.toMatch(/[–—]|\s-\s|\d\s%|^\s|\s$/);
  });

  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should publish the search and share texts and picture of %s',
    async (_id, r) => {
      const seo = r.seo === 'seo' ? t.seo : t.savingSpace.seo;
      expect(seo.title.length).toBeLessThanOrEqual(65);
      expect(seo.description.length).toBeGreaterThanOrEqual(50);
      expect(seo.description.length).toBeLessThanOrEqual(170);
      const meta = await generateResourceMetadata(r, l);
      expect([meta.title, meta.description]).toEqual([seo.title, seo.description]);
      const picture = `https://diboas.com${r.editions[l].shareImage}`;
      expect(JSON.stringify(meta.openGraph)).toContain(picture);
      expect(JSON.stringify(meta.twitter)).toContain(picture);
      expect(meta.alternates?.canonical).toBe(`https://diboas.com/${l}${r.path}`);
      const address = (x: string) => `https://diboas.com/${x}${r.path}`;
      expect(meta.alternates?.languages).toEqual({
        ...Object.fromEntries(SUPPORTED_LOCALES.map((x) => [x, address(x)])),
        'x-default': address('en'),
      });
      expect(meta.openGraph).toMatchObject({
        title: seo.title,
        description: seo.description,
        locale: l,
        images: [{ width: 1200, height: 630 }],
      });
      const entry = sitemap().find((e) => e.url === `https://diboas.com/${l}${r.path}`);
      expect(entry?.images).toEqual([picture]);
      expect(entry?.priority).toBe(0.8);
    }
  );
});

describe('the registrations', () => {
  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should register %s in the English fallback, llms.txt and the audits',
    (id, r) => {
      const en = texts('en');
      const seo = r.seo === 'seo' ? en.seo : en.savingSpace.seo;
      const config = PAGE_SEO_CONFIG[`tools/resources/${id}`];
      expect([config.title, config.description]).toEqual([seo.title, seo.description]);
      const index = texts('en', 'tools-shared').landing.seo;
      expect([PAGE_SEO_CONFIG.tools.title, PAGE_SEO_CONFIG.tools.description]).toEqual([
        index.title,
        index.description,
      ]);
      const flatEn = Object.fromEntries(
        Object.entries(en[r.texts]).map(([k, v]) => [
          `tools-resources.${r.texts}.${k}`,
          v as string,
        ])
      );
      const { title, subtitle, separator } = resourceHeading(r, flatEn);
      const name = separator === ': ' ? `${title}: ${subtitle}` : title;
      expect(read('apps/web/public/llms.txt')).toContain(
        `[${name}](https://diboas.com/en${r.path}): `
      );
      for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
        for (const l of ['en', 'de'])
          expect(read(file), file).toContain(`http://localhost:3000/${l}${r.path}"`);
      for (const spec of ['pageTitles', 'breadcrumbs', 'toolsPayload'])
        expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain(`/${id}`);
    }
  );

  it('should show the first workbook first, and count neither as a calculator', () => {
    expect(RESOURCES.map((r) => r.id)).toEqual([WORKBOOK.id, SAVING_SPACE_WORKBOOK.id]);
    expect(SHIPPED_TOOLS).toHaveLength(11);
    for (const r of RESOURCES) expect(SHIPPED_TOOLS as readonly string[]).not.toContain(r.id);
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
