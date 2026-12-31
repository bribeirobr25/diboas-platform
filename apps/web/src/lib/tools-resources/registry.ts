/**
 * The free material of Money Tools: three workbooks (docs #427, #460, #480) and four challenges (docs #458 to #462), each in
 * four languages, as a PDF to fill in and one to print. The files are the approved ones, byte for byte (WORKBOOK-1). A resource is not a tool: it is not in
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
  readonly id:
    | 'adelaide-money-workbook'
    | 'where-could-this-money-come-from'
    | 'one-amount-different-paths'
    | 'a-little-at-a-time'
    | 'at-my-own-pace'
    | 'a-plan-to-get-there'
    | 'four-weeks-to-get-started';
  readonly path: string;
  /**
   * The block of `tools-resources.json` with this resource's own texts; the lines every page shares are in `workbook`.
   * A challenge's block is `challenges.<id>` (docs #458 to #462).
   */
  readonly texts: 'workbook' | 'savingSpace' | 'oneAmount' | 'challenge';
  /** Where its search and share texts are, in the same file. */
  readonly seo: 'seo' | 'savingSpace.seo' | 'oneAmount.seo' | 'challenge';
  /** "name: subtitle" on one line (the first workbook), or a title with a sentence below it (docs #460, #480, #458 to #462). */
  readonly headingStyle: 'joined' | 'stacked';
  /** Where the Money Tools index lists it: a workbook card, or an item of the "Challenges with Adelaide" group. */
  readonly group: 'workbooks' | 'challenges';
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
  headingStyle: 'joined',
  group: 'workbooks',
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
  headingStyle: 'stacked',
  group: 'workbooks',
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

const W3 = 'one-amount-different-paths';

/**
 * "One amount, different paths" (docs #480, plan L34): BAR approved Draft 02 and delegated the faithful editions. The
 * eight files were generated under that delegation by the rebuilt generator (docs `ops/tools/money-tools-workbook/
 * adelaide-03/`), verified against Draft 02 and validated by Dot (#515 8256180769); EN, ES and DE are AI-assisted
 * translations with no human native review. Integrated byte for byte under these names.
 */
export const ONE_AMOUNT_WORKBOOK = {
  id: W3,
  path: ROUTES.TOOLS_ONE_AMOUNT_WORKBOOK,
  texts: 'oneAmount',
  seo: 'oneAmount.seo',
  headingStyle: 'stacked',
  group: 'workbooks',
  pages: 12,
  fields: 34,
  editions: {
    en: edition(W3, 'en', {
      digital: [
        'Conversations-with-Adelaide-One-amount-different-paths-EN-Digital-Fillable',
        124405,
        'b5a7f13d270bff3588e490198125072d6cb71a831b87cb9698cd8c14ff52ad6a',
      ],
      print: [
        'Conversations-with-Adelaide-One-amount-different-paths-EN-Print-A4',
        92396,
        '371f68bd9bbd4679b8c846b34d56a0e74e57fbc8964a64418b923eb56b1b5863',
      ],
    }),
    'pt-BR': edition(W3, 'pt-BR', {
      digital: [
        'Conversas-com-Adelaide-Um-dinheiro-varios-caminhos-PT-BR-Digital-Preenchivel',
        125302,
        '229305452d346616f581e87884db8eb060c40dc925aa0afbefe391276cb39b32',
      ],
      print: [
        'Conversas-com-Adelaide-Um-dinheiro-varios-caminhos-PT-BR-Impressao-A4',
        93356,
        '5a2059050629adadd65d1e8c91f4c81aa31689db5420d9eebc5a63a2dbd0c289',
      ],
    }),
    es: edition(W3, 'es', {
      digital: [
        'Conversaciones-con-Adelaide-Una-cantidad-varios-caminos-ES-Digital-Rellenable',
        125629,
        '9c5470cc0d9ba93464d8d38f7e660a2b4cc066b6a06593b3f8957435c88f24d8',
      ],
      print: [
        'Conversaciones-con-Adelaide-Una-cantidad-varios-caminos-ES-Impresion-A4',
        93430,
        '3eb692db23eb8f156c2b3bffa07a0dbb23ba68c9a1eeb48790ea43908666b968',
      ],
    }),
    de: edition(W3, 'de', {
      digital: [
        'Gespraeche-mit-Adelaide-Ein-Betrag-viele-Wege-DE-Digital-Ausfuellbar',
        125455,
        '6d867385d94098a3234241b054a3877f2c9ed1ca311c14731ed62bd61a2788e6',
      ],
      print: [
        'Gespraeche-mit-Adelaide-Ein-Betrag-viele-Wege-DE-Druck-A4',
        93346,
        '7ef8ab0bee482dd0bf63e2a42b90722b84afd6a758167f08c6f8175fd4e94ba4',
      ],
    }),
  },
} as const satisfies Resource;

/** The four "Challenges with Adelaide" (docs #458, #459, #461, #462): the founder's approved files and names. */

export const CHALLENGE_A_LITTLE_AT_A_TIME = {
  id: 'a-little-at-a-time',
  path: ROUTES.TOOLS_CHALLENGE_A_LITTLE_AT_A_TIME,
  texts: 'challenge',
  seo: 'challenge',
  headingStyle: 'stacked',
  group: 'challenges',
  pages: 3,
  fields: 56,
  editions: {
    en: edition('a-little-at-a-time', 'en', {
      digital: [
        'Challenges-with-Adelaide-A-little-at-a-time-EN-Digital-Fillable',
        116879,
        'c98d6325b0d7c3a2830dc718985aec98b45090d8f897dbcdc101dcb8628dbe8b',
      ],
      print: [
        'Challenges-with-Adelaide-A-little-at-a-time-EN-Print-A4',
        84999,
        '02b2518f312bb66a2a6de304ebe76434cd487f0055529853a6d09790ef182f24',
      ],
    }),
    'pt-BR': edition('a-little-at-a-time', 'pt-BR', {
      digital: [
        'Desafios-com-Adelaide-Um-pouco-de-cada-vez-PT-BR-Digital-Preenchivel',
        117744,
        'b309b8d98c03406cc2972af09a898909dd8d464699699d64da4bdd10afe2dff2',
      ],
      print: [
        'Desafios-com-Adelaide-Um-pouco-de-cada-vez-PT-BR-Impressao-A4',
        85700,
        'e85917f8c951b6ef87ab0f50758e694d6ca99d98aa3f3736fd9be4449e5e76d2',
      ],
    }),
    es: edition('a-little-at-a-time', 'es', {
      digital: [
        'Desafios-con-Adelaide-Poco-a-poco-ES-Digital-Rellenable',
        118073,
        '791a8395b03f3274fdc12ec5a9153559379a07646458eb25a39608f5618413ae',
      ],
      print: [
        'Desafios-con-Adelaide-Poco-a-poco-ES-Impresion-A4',
        85882,
        '15272a8720ca541d75ec7a12996249fbfaef8287b52ee4e550cabf2531a0b03a',
      ],
    }),
    de: edition('a-little-at-a-time', 'de', {
      digital: [
        'Spar-Challenges-mit-Adelaide-Schritt-fuer-Schritt-DE-Digital-Ausfuellbar',
        118463,
        '9c21f181ee003973026985e34fc433b07ecd7cd188a68cdc9fbe84ced7455329',
      ],
      print: [
        'Spar-Challenges-mit-Adelaide-Schritt-fuer-Schritt-DE-Druck-A4',
        85869,
        '5da14f8abd89e11b227d1d691ab835ff8f63f7b794f2cf151c3244373b54ea15',
      ],
    }),
  },
} as const satisfies Resource;

export const CHALLENGE_AT_MY_OWN_PACE = {
  id: 'at-my-own-pace',
  path: ROUTES.TOOLS_CHALLENGE_AT_MY_OWN_PACE,
  texts: 'challenge',
  seo: 'challenge',
  headingStyle: 'stacked',
  group: 'challenges',
  pages: 4,
  fields: 81,
  editions: {
    en: edition('at-my-own-pace', 'en', {
      digital: [
        'Challenges-with-Adelaide-At-my-own-pace-EN-Digital-Fillable',
        137797,
        '19f891576e0261ee1cd74b76c01fd80232fdebaa7bb4fd287866ff76362082f2',
      ],
      print: [
        'Challenges-with-Adelaide-At-my-own-pace-EN-Print-A4',
        83586,
        'a77ccc56fe764a39c7cbd11cffe8cad4c29bb90a38a0235472429fd4b632cc71',
      ],
    }),
    'pt-BR': edition('at-my-own-pace', 'pt-BR', {
      digital: [
        'Desafios-com-Adelaide-No-meu-ritmo-PT-BR-Digital-Preenchivel',
        139772,
        '59fbfe341e7849d8be3edb20dd3663204818d69f1345f74bd0aec51d07778497',
      ],
      print: [
        'Desafios-com-Adelaide-No-meu-ritmo-PT-BR-Impressao-A4',
        84409,
        'dfaaefbe439d1cee628cdd4427cc12a50512abf5dc10465fded21722e9af1e12',
      ],
    }),
    es: edition('at-my-own-pace', 'es', {
      digital: [
        'Desafios-con-Adelaide-A-mi-ritmo-ES-Digital-Rellenable',
        138979,
        '7190a43e1e99b1b9386b43756857d9ce72353acc43c0e4f8fa237e0903b71e98',
      ],
      print: [
        'Desafios-con-Adelaide-A-mi-ritmo-ES-Impresion-A4',
        84290,
        '5148d427b221e6eabc393f6fab177d0db9dd2896514163bb40922cd15289a260',
      ],
    }),
    de: edition('at-my-own-pace', 'de', {
      digital: [
        'Spar-Challenges-mit-Adelaide-In-meinem-Tempo-DE-Digital-Ausfuellbar',
        139243,
        '89f60a9de5680b2e719b3643c257ef3cc1e8d13fb19dd8da1dc9e56f32946f18',
      ],
      print: [
        'Spar-Challenges-mit-Adelaide-In-meinem-Tempo-DE-Druck-A4',
        84305,
        '9d3623fd6dde9616aa7883ebfe7af6de94b4094c9378aaedf3a78ac706222f02',
      ],
    }),
  },
} as const satisfies Resource;

export const CHALLENGE_A_PLAN_TO_GET_THERE = {
  id: 'a-plan-to-get-there',
  path: ROUTES.TOOLS_CHALLENGE_A_PLAN_TO_GET_THERE,
  texts: 'challenge',
  seo: 'challenge',
  headingStyle: 'stacked',
  group: 'challenges',
  pages: 3,
  fields: 45,
  editions: {
    en: edition('a-plan-to-get-there', 'en', {
      digital: [
        'Challenges-with-Adelaide-A-plan-to-get-there-EN-Digital-Fillable',
        119551,
        '7e5c63d234e1f55d1a384f6a5d991567641e500d5717ea3aed3b4cecb458cea5',
      ],
      print: [
        'Challenges-with-Adelaide-A-plan-to-get-there-EN-Print-A4',
        78440,
        'd19841b780a5fa3ff0173180c8986a606acd3fd2eed311ae130ecf2fac4e1f49',
      ],
    }),
    'pt-BR': edition('a-plan-to-get-there', 'pt-BR', {
      digital: [
        'Desafios-com-Adelaide-Um-plano-ate-la-PT-BR-Digital-Preenchivel',
        120390,
        '99c61f81f797a2958ab2269783fd40da29a777f43656db8eedeeb05f49f676db',
      ],
      print: [
        'Desafios-com-Adelaide-Um-plano-ate-la-PT-BR-Impressao-A4',
        79227,
        '930bd370dda71299a06f2f52246390880e60c23622e629ec90113afd0c75e6ec',
      ],
    }),
    es: edition('a-plan-to-get-there', 'es', {
      digital: [
        'Desafios-con-Adelaide-Un-plan-para-llegar-ES-Digital-Rellenable',
        120573,
        '5a4e59dad55274a283c00120db45a88d51feb4af3620d1fcfaf6799b896900d1',
      ],
      print: [
        'Desafios-con-Adelaide-Un-plan-para-llegar-ES-Impresion-A4',
        79318,
        'd772130c22b999a7c7603411720eb10df68617d8fcf540aacb640d7d6ac5dfe6',
      ],
    }),
    de: edition('a-plan-to-get-there', 'de', {
      digital: [
        'Spar-Challenges-mit-Adelaide-Ein-Plan-bis-dahin-DE-Digital-Ausfuellbar',
        120587,
        '9c20fb5a211cd8d9784091d48b79a6e64b6175d0ba29e29366c4dd1405833c12',
      ],
      print: [
        'Spar-Challenges-mit-Adelaide-Ein-Plan-bis-dahin-DE-Druck-A4',
        79249,
        '75b23d9a9cb8946070199c0ec14b9c3f9bebd29c3f908fa94aeeee4d32251dde',
      ],
    }),
  },
} as const satisfies Resource;

export const CHALLENGE_FOUR_WEEKS_TO_GET_STARTED = {
  id: 'four-weeks-to-get-started',
  path: ROUTES.TOOLS_CHALLENGE_FOUR_WEEKS,
  texts: 'challenge',
  seo: 'challenge',
  headingStyle: 'stacked',
  group: 'challenges',
  pages: 3,
  fields: 8,
  editions: {
    en: edition('four-weeks-to-get-started', 'en', {
      digital: [
        'Challenges-with-Adelaide-Four-weeks-to-get-started-EN-Digital-Fillable',
        88031,
        '86b9092471807df0831f202d197f763bd46740645352a63938cf8dfa2489fea0',
      ],
      print: [
        'Challenges-with-Adelaide-Four-weeks-to-get-started-EN-Print-A4',
        78592,
        'd63427973646be8b7ca4a57d6c70840ea13ca170aace1053b7d25ba9cd29ecdc',
      ],
    }),
    'pt-BR': edition('four-weeks-to-get-started', 'pt-BR', {
      digital: [
        'Desafios-com-Adelaide-Quatro-semanas-para-comecar-PT-BR-Digital-Preenchivel',
        88578,
        '78e56d42dfa4e6a7ec02ea292f585de0fd2f90b03c41c391cad92225fbfa1a63',
      ],
      print: [
        'Desafios-com-Adelaide-Quatro-semanas-para-comecar-PT-BR-Impressao-A4',
        79196,
        'e4bc6eeeb8bfe5d74c4d61f0c408cb1d7a42f4339d4d63bb1c9a37e2497745d5',
      ],
    }),
    es: edition('four-weeks-to-get-started', 'es', {
      digital: [
        'Desafios-con-Adelaide-Cuatro-semanas-para-empezar-ES-Digital-Rellenable',
        88542,
        '489896819b782c0493ac72675bc5ecb02c1f43792419c4c542081bedb6caf370',
      ],
      print: [
        'Desafios-con-Adelaide-Cuatro-semanas-para-empezar-ES-Impresion-A4',
        79097,
        '76d4379fcc190ae31439a3bfe3dc84cfcd6cb7c165f651d20288fcef7eb6b624',
      ],
    }),
    de: edition('four-weeks-to-get-started', 'de', {
      digital: [
        'Spar-Challenges-mit-Adelaide-Vier-Wochen-fuer-den-Anfang-DE-Digital-Ausfuellbar',
        88613,
        '1c2b6439ad487b799e8cd3d893dc887c8324f236670a3ab06b32c7c8055150d0',
      ],
      print: [
        'Spar-Challenges-mit-Adelaide-Vier-Wochen-fuer-den-Anfang-DE-Druck-A4',
        79098,
        'ef96cc95058fc2f422f1ecee90551c26e144e77e0955525cbde9e74c49bf7edf',
      ],
    }),
  },
} as const satisfies Resource;

/** In the order the Money Tools index shows them: the first workbook stays the featured card, the challenges 01 to 04. */
/**
 * The page path of a resource named by id, or null when the list has no such resource: a talk's link to a resource
 * (`LessonBlocks.resource`) resolves here on the server, so a resource that is not live yet renders no link.
 */
export function resourcePath(
  id: string | undefined,
  resources: readonly Pick<Resource, 'id' | 'path'>[] = RESOURCES
): string | null {
  return (id && resources.find((r) => r.id === id)?.path) || null;
}

export const RESOURCES: readonly Resource[] = [
  WORKBOOK,
  SAVING_SPACE_WORKBOOK,
  ONE_AMOUNT_WORKBOOK,
  CHALLENGE_A_LITTLE_AT_A_TIME,
  CHALLENGE_AT_MY_OWN_PACE,
  CHALLENGE_A_PLAN_TO_GET_THERE,
  CHALLENGE_FOUR_WEEKS_TO_GET_STARTED,
];
