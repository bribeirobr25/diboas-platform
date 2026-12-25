/**
 * The Learn redesign (docs #393): what its texts and registry must keep.
 *
 * - The seven talks sit under three topics, in series order, none split.
 * - Every talk lists sources; every source is used and has a label in every language.
 * - The one shared line says both things REAL_TALK.md section 10 asks of every talk (who runs
 *   diBoaS, and that this is not advice), and Talk 6 says diBoaS does not lend money, unqualified.
 * - Tool pages that name Talk 1 use its current title.
 * - The English search fallbacks in code are the catalogue's own texts.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LOCALES } from '@diboas/i18n/config';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { LESSONS, LESSON_SOURCES, getSeriesLessons } from '@/lib/learn';
import { generateLessonMetadata } from '@/lib/learn/lessonMetadata';

const ROOT = join(__dirname, '../../../../../../packages/i18n/translations');
type Json = Record<string, unknown>;
const read = (locale: string, ns: string): Json =>
  JSON.parse(readFileSync(join(ROOT, locale, `${ns}.json`), 'utf8')) as Json;
const at = (obj: Json, path: string): string =>
  path.split('.').reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj) as string;

describe('topics and sources', () => {
  it('should keep the talks of each topic together, in series order', () => {
    expect(getSeriesLessons().map((talk) => talk.group)).toEqual([
      ...Array(2).fill('growth'),
      ...Array(3).fill('space'),
      ...Array(2).fill('debt'),
    ]);
  });

  // Written out, not derived: a talk citing the wrong page must fail here.
  it('should cite exactly the approved pages, in order, for each talk', () => {
    const lists = Object.fromEntries(
      Object.values(LESSONS).map((talk) => [talk.id, talk.sources.join(' ')])
    );
    expect(lists).toEqual({
      'compound-interest': 's1 s2 s3',
      'money-objective': 's4 s6',
      'pay-yourself-first': 's4 s5 s6',
      'ten-percent': 's9 s1 s6 s2',
      'seventy-percent': 's4 s5',
      'clearing-debt': 's7 s8 s4',
      'putting-it-together': 's1 s2 s4 s5',
    });
    const pages: Record<keyof typeof LESSON_SOURCES, RegExp> = {
      s1: /investor\.gov\/.*\/glossary\/compound-interest$/,
      s2: /investor\.gov\/.*\/investor-bulletins-47$/,
      s3: /investor\.gov\/.*\/asset-allocation\?view=full$/,
      s4: /consumerfinance\.gov\/.*\/assess-your-spending\/$/,
      s5: /consumerfinance\.gov\/.*emergency-fund\/$/,
      s6: /consumerfinance\.gov\/.*goal-planning_worksheet\.pdf$/,
      s7: /consumerfinance\.gov\/.*pay-off-my-credit-card-balance.*-en-48\/$/,
      s8: /consumerfinance\.gov\/.*what-does-apr-mean-en-44\/$/,
      s9: /penguinrandomhouse\.com\/authors\/233902\/george-s-clason\/$/,
    };
    for (const [id, pattern] of Object.entries(pages))
      expect(LESSON_SOURCES[id as keyof typeof LESSON_SOURCES], id).toMatch(pattern);
  });

  it('should list known sources for every talk, use every source, and link over https', () => {
    const used = new Set(Object.values(LESSONS).flatMap((talk) => talk.sources));
    for (const talk of Object.values(LESSONS)) expect(talk.sources.length).toBeGreaterThan(0);
    expect([...used].sort()).toEqual(Object.keys(LESSON_SOURCES).sort());
    for (const url of Object.values(LESSON_SOURCES)) expect(url).toMatch(/^https:\/\//);
  });
});

describe.each(SUPPORTED_LOCALES)('texts (%s)', (locale) => {
  const learn = read(locale, 'learn');

  it('should label every source', () => {
    for (const id of Object.keys(LESSON_SOURCES))
      expect(at(learn, `redesign.sourceLabels.${id}`)?.length).toBeGreaterThan(0);
  });

  it('should name the conflict of interest and that it is not advice in the shared line', () => {
    const line = at(learn, 'redesign.reading.disclosure');
    const says: Record<string, [RegExp, RegExp]> = {
      en: [/I run diBoaS/, /educational, not financial advice/],
      'pt-BR': [/Eu sou responsável pela diBoaS/, /educativo, não uma recomendação financeira/],
      es: [/Soy responsable de diBoaS/, /educativa, no una recomendación financiera/],
      de: [/Ich stehe hinter diBoaS/, /dient dem Lernen und ist keine Finanzberatung/],
    };
    for (const pattern of says[locale]) expect(line).toMatch(pattern);
  });

  it('should say in Talk 6 that diBoaS does not lend money, with no qualifier', () => {
    const text = JSON.stringify(at(read(locale, 'learn-clearing-debt'), 'beat3.intro'));
    const says: Record<string, string> = {
      en: 'diBoaS does not lend money.',
      'pt-BR': 'A diBoaS não empresta dinheiro.',
      es: 'diBoaS no presta dinero.',
      de: 'diBoaS vergibt keine Kredite.',
    };
    expect(text).toContain(says[locale]);
    // "…through this tool" would imply it lends elsewhere (founder 2026-12-24).
    expect(text).not.toMatch(/through this|por ess[ae]|a través de|über dieses/i);
  });

  it('should call the Money Jobs and goal tools by the names on their own pages', () => {
    const jobs = at(read(locale, 'tools-money-jobs'), 'landing.cardTitle');
    expect(at(learn, 'redesign.tools.jobs.title')).toBe(jobs);
    if (locale !== 'en')
      expect(at(learn, 'redesign.tools.goal.title')).toBe(
        at(read(locale, 'tools-goal-savings'), 'landing.cardTitle')
      );
    for (const ns of [
      'pay-yourself-first',
      'seventy-percent',
      'clearing-debt',
      'putting-it-together',
    ])
      expect(at(read(locale, `learn-${ns}`), 'beat3.toolDeepLink'), ns).toContain(jobs);
  });

  it('should name Talk 1 by its current title wherever a tool page links to it', () => {
    const title = at(read(locale, 'learn-compound-interest'), 'lesson.h1');
    const links = readdirSync(join(ROOT, locale))
      .filter((file) => file.startsWith('tools-'))
      .map((file) => read(locale, file.replace('.json', '')).lessonLink as Json | undefined)
      .filter((link): link is Json => Boolean(link))
      .filter((link) => (link.href ?? '/learn/compound-interest') !== '/business');
    expect(links).toHaveLength(9);
    for (const link of links) expect(link.linkText).toContain(title);
  });
});

// Docs #413. Written by hand, never read from the catalogue under test.
const TOOL_SECTION: Record<string, [calculator: string, section: string]> = {
  en: ['Back to the calculator', 'Back to the tool section'],
  'pt-BR': ['Voltar à calculadora', 'Voltar à seção da ferramenta'],
  es: ['Volver a la calculadora', 'Volver a la sección de la herramienta'],
  de: ['Zurück zum Rechner', 'Zurück zum Abschnitt mit dem Rechner'],
};
/** Shared labels of `learn.json`: the example's caption, Talk 1's three lines, its date line. */
const LABELS: Record<string, [caption: string, lines: string[], updated: string]> = {
  en: [
    'Worked example',
    [
      'Example A ({scenarioConservative})',
      'Example B ({scenarioHistorical})',
      'Example C ({scenarioOptimistic})',
    ],
    'Calculator assumptions last updated:',
  ],
  'pt-BR': [
    'Exemplo com números fictícios',
    [
      'Exemplo A ({scenarioConservative})',
      'Exemplo B ({scenarioHistorical})',
      'Exemplo C ({scenarioOptimistic})',
    ],
    'Última atualização das premissas da calculadora:',
  ],
  es: [
    'Ejemplo con cifras ficticias',
    [
      'Ejemplo A ({scenarioConservative})',
      'Ejemplo B ({scenarioHistorical})',
      'Ejemplo C ({scenarioOptimistic})',
    ],
    'Última actualización de los supuestos de la calculadora:',
  ],
  de: [
    'Rechenbeispiel',
    [
      'Beispiel A ({scenarioConservative})',
      'Beispiel B ({scenarioHistorical})',
      'Beispiel C ({scenarioOptimistic})',
    ],
    'Annahmen des Rechners zuletzt aktualisiert:',
  ],
};
/** The founder's yes of 2026-12-25 to the first two; the third is the tool pages' own and did not change. */
const LEGAL_LINES: Record<string, [disclosure: string, lesson: string, toolPages: string]> = {
  en: [
    'I run diBoaS. Check the math yourself; this conversation is educational, not financial advice.',
    'This calculator is an educational example using assumed constant annual rates. No real money is moved. Real investments can involve risk, costs and taxes, and past results do not guarantee future results. Use only money you can afford to lose for real investments. diBoaS is not a bank and your funds are not insured.',
    'Illustrative figures based on historical compound interest assumptions. Past performance does not guarantee future results. Use only money you can afford to lose. diBoaS is not a bank and your funds are not insured.',
  ],
  'pt-BR': [
    'Eu sou responsável pela diBoaS. Confira as contas por conta própria; este papo é educativo, não uma recomendação financeira.',
    'Esta calculadora é um exemplo educativo com taxas anuais constantes hipotéticas. Nenhum dinheiro real é movimentado. Investimentos reais podem envolver riscos, custos e impostos, e resultados passados não garantem resultados futuros. Em investimentos reais, use apenas dinheiro que você pode perder. O diBoaS não é um banco e seus fundos não são segurados.',
    'Valores ilustrativos baseados em premissas históricas de juros compostos. Desempenho passado não garante resultados futuros. Use apenas dinheiro que você pode perder. O diBoaS não é um banco e seus fundos não são segurados.',
  ],
  es: [
    'Soy responsable de diBoaS. Comprueba las cuentas por tu cuenta; esta conversación es educativa, no una recomendación financiera.',
    'Esta calculadora es un ejemplo educativo con tipos anuales constantes hipotéticos. No se mueve dinero real. Las inversiones reales pueden implicar riesgos, gastos e impuestos, y los resultados pasados no garantizan resultados futuros. En inversiones reales, usa solo dinero que puedas permitirte perder. diBoaS no es un banco y tus fondos no están asegurados.',
    'Cifras ilustrativas basadas en supuestos históricos de interés compuesto. Rentabilidades pasadas no garantizan resultados futuros. Usa solo dinero que puedas permitirte perder. diBoaS no es un banco y tus fondos no están asegurados.',
  ],
  de: [
    'Ich stehe hinter diBoaS. Prüfe die Rechnung selbst; dieses Gespräch dient dem Lernen und ist keine Finanzberatung.',
    'Dieser Rechner ist ein Lernbeispiel mit angenommenen konstanten Jahreszinssätzen. Es wird kein echtes Geld bewegt. Echte Anlagen können Risiken, Kosten und Steuern mit sich bringen. Vergangene Ergebnisse garantieren keine zukünftigen Ergebnisse. Verwende bei echten Anlagen nur Geld, das du verlieren kannst. diBoaS ist keine Bank und deine Gelder sind nicht versichert.',
    'Veranschaulichende Zahlen basierend auf historischen Annahmen zum Zinseszins. Vergangene Wertentwicklungen garantieren keine zukünftigen Ergebnisse. Verwende nur Geld, das du verlieren kannst. diBoaS ist keine Bank und deine Gelder sind nicht versichert.',
  ],
};

describe.each(SUPPORTED_LOCALES.map((l) => [l] as const))('docs #413 · %s', (locale) => {
  const talks = Object.values(LESSONS);

  it('should name the part the end button leads to: the calculator in Talk 1, else the tool section', () => {
    for (const talk of talks)
      expect(at(read(locale, talk.namespace), 'beat3.cta.primary'), talk.id).toBe(
        TOOL_SECTION[locale][talk.blocks.beat3Tool.kind === 'embeddedCalculator' ? 0 : 1]
      );
  });

  it('should frame a paragraph with real amounts as the worked example, with a result in bold', () => {
    for (const talk of talks) {
      const { example, beat3Tool } = talk.blocks;
      expect(Boolean(example), talk.id).toBe(beat3Tool.kind === 'toolCard');
      if (!example) continue;
      const text = at(
        read(locale, talk.namespace),
        `${example.beat}.${example.list}.${example.index}`
      );
      expect(text.match(/\d/g)?.length ?? 0, talk.id).toBeGreaterThanOrEqual(6);
      const bold = text.match(/\*\*[^*]+\*\*/g) ?? [];
      expect(bold.length, talk.id).toBeGreaterThanOrEqual(1);
      expect(text.replace(/\*\*[^*]+\*\*/g, ''), `${talk.id}: unpaired mark`).not.toContain('*');
    }
  });

  it('should have a closing heading of its own exactly where the registry says so', () => {
    for (const talk of talks)
      expect(Boolean(at(read(locale, talk.namespace), 'beat3.closingTitle')), talk.id).toBe(
        Boolean(talk.blocks.ownClosingTitle)
      );
    expect(talks.filter((t) => t.blocks.ownClosingTitle).map((t) => t.id)).toEqual([
      'putting-it-together',
    ]);
  });

  it('should give every talk its own search title and description, and one name everywhere else', () => {
    const seo = talks.map((t) => read(locale, t.namespace).seo as Json);
    for (const field of ['title', 'description'])
      expect(new Set(seo.map((s) => s[field])).size, field).toBe(talks.length);
    for (const talk of talks)
      expect(at(read(locale, 'learn'), `arc.${talk.id}.title`), talk.id).toBe(
        at(read(locale, talk.namespace), 'lesson.h1')
      );
  });

  it('should say the search title in the tab and the name of the talk on a shared link', async () => {
    for (const talk of talks) {
      const own = read(locale, talk.namespace);
      const meta = await generateLessonMetadata(talk.id, locale);
      expect(meta.title, talk.id).toBe(at(own, 'seo.title'));
      for (const card of [meta.openGraph, meta.twitter]) {
        expect(card?.title, talk.id).toBe(at(own, 'lesson.h1'));
        expect(card?.description, talk.id).toBe(at(own, 'seo.description'));
      }
    }
  });

  it('should keep the approved words of the example caption and of the calculator in Talk 1', () => {
    const own = read(locale, 'learn');
    const label = (key: string) => at(own, `redesign.lessonCalculator.${key}`);
    expect([
      at(own, 'redesign.reading.exampleCaption'),
      ['outputConservative', 'outputHistorical', 'outputOptimistic'].map(label),
      label('lastUpdatedLabel'),
    ]).toEqual(LABELS[locale]);
  });

  it('should say the legal texts word for word as they were approved', () => {
    expect([
      at(read(locale, 'learn'), 'redesign.reading.disclosure'),
      at(read(locale, 'learn'), 'redesign.lessonCalculator.disclaimer'),
      at(read(locale, 'common'), 'disclaimers.educationalProjection'),
    ]).toEqual(LEGAL_LINES[locale]);
  });
});

describe('search fallbacks', () => {
  it('should equal the English catalogue for Learn and every talk', () => {
    const pages: [string, string][] = [
      ['learn', 'learn'],
      ...Object.values(LESSONS).map((t): [string, string] => [`learn/${t.slug}`, t.namespace]),
    ];
    const config = PAGE_SEO_CONFIG as Record<string, { title: string; description: string }>;
    for (const [key, ns] of pages) {
      expect(config[key].title, key).toBe(at(read('en', ns), 'seo.title'));
      expect(config[key].description, key).toBe(at(read('en', ns), 'seo.description'));
    }
  });
});
