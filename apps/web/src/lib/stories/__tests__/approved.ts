/**
 * The Learn stories as approved: the address of every source, which paragraph cites it, which paragraph links where, and
 * a hash of each part of the text in each language. "Equal in four languages" does not catch a fact that is wrong in all
 * four, so a changed text fails here until someone has read it again and updated its hash.
 */
export const APPROVED: Record<
  string,
  {
    sources: string[][];
    citations: Record<string, string[]>;
    links: Record<string, string[]>;
    texts: Record<string, Record<string, string>>;
  }
> = {
  'monetary-reforms': {
    sources: [
      ['tv-camara', 'https://www.camara.leg.br/tv/176995-laboratorio-brasil/', 'pt'],
      ['real-plan', 'https://www.bcb.gov.br/controleinflacao/planoreal', 'pt'],
      [
        'cash-limits',
        'https://www.argentina.gob.ar/normativa/nacional/decreto-1570-2001-70355/texto',
        'es',
      ],
      [
        'argentina-review',
        'https://www.elibrary.imf.org/display/book/9781589063808/ch001.xml',
        'en',
      ],
      [
        'exchange-law',
        'https://www.argentina.gob.ar/normativa/nacional/ley-25561-71477/texto',
        'es',
      ],
      [
        'conversion',
        'https://www.argentina.gob.ar/normativa/nacional/decreto-214-2002-72017/texto',
        'es',
      ],
      [
        'zig-launch',
        'https://www.rbz.co.zw/documents/mps/2024/2024_Monetary_Policy_Statement_at_a_Glance.pdf',
        'en',
      ],
      ['zig-rate', 'https://www.rbz.co.zw/documents/ar/2024%20ANNUAL%20REPORT.pdf#page=30', 'en'],
      [
        'zig-imf',
        'https://www.imf.org/en/news/articles/2025/10/02/pr-25323-zimbabwe-imf-executive-board-concludes-2025-article-iv-consultation',
        'en',
      ],
      [
        'gold-window',
        'https://www.federalreservehistory.org/essays/gold-convertibility-ends',
        'en',
      ],
      [
        'dollar-role',
        'https://www.federalreserve.gov/econres/notes/feds-notes/the-international-role-of-the-u-s-dollar-2025-edition-20250718.html',
        'en',
      ],
      [
        'dollar-funding',
        'https://www.bis.org/publications/cgfs-paper-65-us-dollar-funding-international-perspective',
        'en',
      ],
    ],
    citations: {
      'brazil-0': ['tv-camara'],
      'brazil-2': ['real-plan'],
      'argentina-0': ['cash-limits', 'argentina-review'],
      'argentina-1': ['argentina-review', 'exchange-law', 'conversion'],
      'zimbabwe-0': ['zig-launch'],
      'zimbabwe-1': ['zig-rate', 'zig-imf'],
      'abroad-0': ['gold-window'],
      'abroad-1': ['dollar-role', 'dollar-funding'],
    },
    links: {
      'zimbabwe-1': ['zig'],
      'abroad-0': ['gold1971'],
    },
    texts: {
      en: {
        title: '717b66484079f7df',
        description: 'eb868f2b93303e31',
        category: 'ac5553bb342f7aed',
        format: '95ba817357d11a83',
        subtitle: '975be4962334ff02',
        figures: 'a4044bbc7f79504a',
        nextStep: '1dea23df3482aece',
        details: 'e85f61a493d4fd4e',
        sources: '9f02a1938f47b5cc',
        'sections.opening': '28e1311a062c9257',
        'sections.brazil': 'e516fb58e06bde00',
        'sections.argentina': '102705316b7b88aa',
        'sections.zimbabwe': 'c32e4849fa6ef221',
        'sections.abroad': 'c34a1344257cfed2',
        'sections.plans': '5913bf2fe9eeccee',
      },
      'pt-BR': {
        title: '85fc3e6e6afdcbcd',
        description: '78e4c5bee6c78c17',
        category: 'd194d7eb9d473363',
        format: '4770696b06fe95d3',
        subtitle: '2966b0a0ab731cbc',
        figures: 'a2418a5c70863f5a',
        nextStep: 'c2761337a0fc449e',
        details: '21983e2684daef72',
        sources: '6d53ef9d1febdfee',
        'sections.opening': '68f9ca16344f941a',
        'sections.brazil': '26ee8b6bb69fe4a2',
        'sections.argentina': 'd2f4a9c23f77cbe6',
        'sections.zimbabwe': 'db1ac2bc9988f0fb',
        'sections.abroad': '64c64053a21b1e99',
        'sections.plans': '9eadbf3801c59bae',
      },
      es: {
        title: '4e68eb12645999b4',
        description: '2087fd50f75e0952',
        category: '2134062fed439e1b',
        format: 'ce5c8ded5cb3b9b8',
        subtitle: '2e8a8b6d692ed314',
        figures: 'c93873b7dde75342',
        nextStep: '7309e8cee8450fc0',
        details: '5b6e31537cc5cfac',
        sources: '60fb0f29ffb9428b',
        'sections.opening': '39068c0077c7506f',
        'sections.brazil': 'b305c2752fdfa570',
        'sections.argentina': 'f2b313746f4fd7e9',
        'sections.zimbabwe': '9f4cb758008725af',
        'sections.abroad': '83dff381bfffbe82',
        'sections.plans': '9e956b3ef605328f',
      },
      de: {
        title: 'ba9fee274ddd3f17',
        description: 'a6852ad01b547cb8',
        category: '2b7840eeaaff6fb3',
        format: 'a331c65a92c50f8d',
        subtitle: '7bfe96e3eaa989ca',
        figures: 'e4cc077d20f6b124',
        nextStep: 'e7ade95322302e52',
        details: '1aa4aefc6c0f2404',
        sources: 'cbc008b9df32e414',
        'sections.opening': '4ee322e64cf74503',
        'sections.brazil': 'ce8dca2ae0c26987',
        'sections.argentina': '6676f6fc3494c05e',
        'sections.zimbabwe': '7789396be470aefe',
        'sections.abroad': '91ea1597b634b679',
        'sections.plans': 'b03e4a0e223a6221',
      },
    },
  },
};

/** The words every story page shares (`stories.ui`), by the same rule. */
export const APPROVED_UI: Record<string, string> = {
  en: '84a71b2ab404fe63',
  'pt-BR': '11644296d139ed89',
  es: '0a3bdd63e5042580',
  de: '2569c58c2b146b52',
};
