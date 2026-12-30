/**
 * The free material of Money Tools: two workbooks (docs #427, #460), each in four languages, as a PDF to fill in and one to
 * print. The files are the founder's approved ones, byte for byte (WORKBOOK-1). A resource is not a tool: it is not in
 * `SHIPPED_TOOLS`. `Record<SupportedLocale, …>` makes a missing language a type error; nothing falls back to another one.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import { ROUTES } from '@/config/routes';

/** The two ways to use it, in the order the page shows them. */
export const RESOURCE_VARIANTS = ['digital', 'print'] as const;
export type ResourceVariant = (typeof RESOURCE_VARIANTS)[number];

export interface ResourceFile {
  /** Address and, through its last part, the name the reader's copy gets. */
  readonly href: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface ResourceEdition {
  readonly cover: string;
  /** 1200 × 630, in the reader's language. */
  readonly shareImage: string;
  readonly files: Readonly<Record<ResourceVariant, ResourceFile>>;
}

export interface Resource {
  /** Also its `PAGE_SEO_CONFIG` key, `tools/resources/<id>`, and its folder under `/assets/downloads/`. */
  readonly id: 'adelaide-money-workbook' | 'where-could-this-money-come-from';
  readonly path: string;
  /** The block of `tools-resources.json` with this resource's own texts; the lines both pages share are in `workbook`. */
  readonly texts: 'workbook' | 'savingSpace';
  /** Where its search and share texts are, in the same file. */
  readonly seo: 'seo' | 'savingSpace.seo';
  readonly pages: number;
  /** Digital edition's form fields, as counted by WORKBOOK-1. */
  readonly fields: number;
  readonly editions: Readonly<Record<SupportedLocale, ResourceEdition>>;
}

/** `next.config.js` gives every folder under `/assets/downloads/` one hour of cache and keeps its PDFs out of search. */
const DOWNLOADS = '/assets/downloads';

type FileFacts = readonly [name: string, bytes: number, sha256: string];

function edition(
  folder: string,
  locale: SupportedLocale,
  files: Readonly<Record<ResourceVariant, FileFacts>>
): ResourceEdition {
  const base = `${DOWNLOADS}/${folder}/${locale}`;
  const file = ([name, bytes, sha256]: FileFacts): ResourceFile => ({
    href: `${base}/${name}.pdf`,
    bytes,
    sha256,
  });
  return {
    cover: `${base}/cover.avif`,
    shareImage: `${base}/share.jpg`,
    files: { digital: file(files.digital), print: file(files.print) },
  };
}

const W1 = 'adelaide-money-workbook';

export const WORKBOOK = {
  id: W1,
  path: ROUTES.TOOLS_WORKBOOK,
  texts: 'workbook',
  seo: 'seo',
  pages: 12,
  fields: 46,
  editions: {
    en: edition(W1, 'en', {
      digital: [
        'conversations-with-adelaide-fillable',
        573620,
        '219c6d8ebeba1b1b538b6bbd9462176fe5170e4c97b6c39ff7fc73350544dcbf',
      ],
      print: [
        'conversations-with-adelaide-print-a4',
        524895,
        'ce9e38717cac80d825945b0628df95fe792ce5db0a677883794600804e5c3e50',
      ],
    }),
    'pt-BR': edition(W1, 'pt-BR', {
      digital: [
        'conversas-com-adelaide-preencher',
        512057,
        '0b3d96de551dea01cb65943d58dbca070bf7d1a4eb82b02d2f65b4c7fbdc6af0',
      ],
      print: [
        'conversas-com-adelaide-imprimir-a4',
        107701,
        '9d90683893cff4d8c8cd4a23d1683d758e258694bfa42afd7abb206913813711',
      ],
    }),
    es: edition(W1, 'es', {
      digital: [
        'conversaciones-con-adelaide-rellenar',
        564143,
        '0a156aa23de78078dcb33b939006c3f9399dc8ec381b75393afafa872e53ef5a',
      ],
      print: [
        'conversaciones-con-adelaide-imprimir-a4',
        513240,
        '25c2c1ee2293b78b52274474a696a4c53c796fa6a23c186410dd7e7e61d11975',
      ],
    }),
    de: edition(W1, 'de', {
      digital: [
        'gespraeche-mit-adelaide-ausfuellen',
        132975,
        'da6cacf8845d211c670309f8f8ec5c28a81f9ee3171c1be8a83abb61fe18c95b',
      ],
      print: [
        'gespraeche-mit-adelaide-drucken-a4',
        107360,
        'c451625f833272b7143b0d214ca054c451110749894ae17ecb24181b22b4cd8e',
      ],
    }),
  },
} as const satisfies Resource;

const W2 = 'where-could-this-money-come-from';

/** "Where could this money come from?" (docs #460): the founder's approved files, under their approved names. */
export const SAVING_SPACE_WORKBOOK = {
  id: W2,
  path: ROUTES.TOOLS_SAVING_SPACE_WORKBOOK,
  texts: 'savingSpace',
  seo: 'savingSpace.seo',
  pages: 10,
  fields: 19,
  editions: {
    en: edition(W2, 'en', {
      digital: [
        'Conversations-with-Adelaide-Where-could-this-money-come-from-EN-Digital-Fillable',
        108378,
        '79234ae57b43e2ca5b67c4629e3c7e7a49e17330ad27e6e17bf86b417cea6b93',
      ],
      print: [
        'Conversations-with-Adelaide-Where-could-this-money-come-from-EN-Print-A4',
        91995,
        '0447f209a0c459a830fef321fe7a630bc0824f959d54119eec1d0a8451705ee1',
      ],
    }),
    'pt-BR': edition(W2, 'pt-BR', {
      digital: [
        'Conversas-com-Adelaide-De-onde-pode-vir-esse-dinheiro-PT-BR-Digital-Preenchivel',
        109374,
        '27f581cf1facb90072adafcfd83ab250c3d3db9a458c1841d1ca65e56339013b',
      ],
      print: [
        'Conversas-com-Adelaide-De-onde-pode-vir-esse-dinheiro-PT-BR-Impressao-A4',
        92960,
        'ff495daa4a03db6eb624f195cda8fd13c55b1925fd349266de095aabe171c4ff',
      ],
    }),
    es: edition(W2, 'es', {
      digital: [
        'Conversaciones-con-Adelaide-De-donde-podria-salir-ese-dinero-ES-Digital-Rellenable',
        109669,
        '625fcca22f1fc14cc8cbecb9b0baedd588428603c22a4e5c7220870e50cca79a',
      ],
      print: [
        'Conversaciones-con-Adelaide-De-donde-podria-salir-ese-dinero-ES-Impresion-A4',
        93254,
        '03ec6cb5c9c583c84485e6a4fbb2430af14d0904ea44ba5d54bc4db8408e0f20',
      ],
    }),
    de: edition(W2, 'de', {
      digital: [
        'Gespraeche-mit-Adelaide-Woher-koennte-das-Geld-kommen-DE-Digital-Ausfuellbar',
        109866,
        'b912668b5a6f839cdc8bd458d7a6b185d6d1e7c897901e36bd4b5420aff24755',
      ],
      print: [
        'Gespraeche-mit-Adelaide-Woher-koennte-das-Geld-kommen-DE-Druck-A4',
        93329,
        'de48c87ceeedb0cef6d1ee37d2e7167fde84ae58cca3148677d5a0f365bb5c25',
      ],
    }),
  },
} as const satisfies Resource;

/** In the order the Money Tools index shows them: the first workbook stays the featured card. */
export const RESOURCES: readonly Resource[] = [WORKBOOK, SAVING_SPACE_WORKBOOK];
