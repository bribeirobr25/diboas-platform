/**
 * The free material of Money Tools (docs #427). Today: one workbook, in four languages, as a PDF to fill in and one to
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

/** `next.config.js` gives this folder one hour of cache and keeps its PDFs out of search results. */
const FOLDER = '/assets/downloads/adelaide-money-workbook';

type FileFacts = readonly [name: string, bytes: number, sha256: string];

function edition(
  locale: SupportedLocale,
  files: Readonly<Record<ResourceVariant, FileFacts>>
): ResourceEdition {
  const file = ([name, bytes, sha256]: FileFacts): ResourceFile => ({
    href: `${FOLDER}/${locale}/${name}.pdf`,
    bytes,
    sha256,
  });
  return {
    cover: `${FOLDER}/${locale}/cover.avif`,
    shareImage: `${FOLDER}/${locale}/share.jpg`,
    files: { digital: file(files.digital), print: file(files.print) },
  };
}

export const WORKBOOK = {
  id: 'adelaide-money-workbook',
  path: ROUTES.TOOLS_WORKBOOK,
  editions: {
    en: edition('en', {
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
    'pt-BR': edition('pt-BR', {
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
    es: edition('es', {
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
    de: edition('de', {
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
  } satisfies Record<SupportedLocale, ResourceEdition>,
} as const;
