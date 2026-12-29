/** Every Learn story is registered everywhere a page must be: search, share, sitemap, Learn's cards, audits (docs #387). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { leaks, readSource, sourceFiles } from '@/test/browserImports';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { LIBRARY_STORIES } from '@/lib/learn/library';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { STORY_CARDS } from '../cards';
import { generateStoryMetadata } from '../metadata';
import { STORIES, type StoryId } from '../registry';

const ROOT = path.resolve(__dirname, '../../../../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const texts = (locale: string, ns: string) =>
  JSON.parse(read(`packages/i18n/translations/${locale}/${ns}.json`));

/** As approved (docs #411), so a title cannot land on the wrong page: gold, reforms, Franklin, growth, Germany, the dollar, stablecoins, phone banking, the three hyperinflations. */
const SEARCH_TITLES = {
  en: [
    "Gold history: from an ancient necklace to today's markets",
    'Instant payments: a global history',
    'Financial crises in history: twelve true stories',
    'Currency reforms: what happens when countries change their money?',
    'Benjamin Franklin and compound interest: a 200-year gift',
    'Why a 20% gain does not undo a 20% loss',
    "Germany's 1923 hyperinflation: what happened to purchasing power?",
    "What if the US dollar's global role changed?",
    'What are stablecoins? How they work and their risks',
    'Digital bank, fintech or payment app: the difference',
    'Hyperinflation explained: Germany, Hungary and Zimbabwe',
  ],
  'pt-BR': [
    'História do ouro: de uma joia antiga aos mercados de hoje',
    'Pagamentos instantâneos: uma história global',
    'Crises financeiras na história: doze casos reais',
    'Reformas monetárias: o que acontece quando os países mudam o dinheiro?',
    'Benjamin Franklin e os juros compostos: um plano de 200 anos',
    'Por que uma alta de 20% não compensa uma queda de 20%',
    'Hiperinflação alemã de 1923: o que aconteceu com o poder de compra?',
    'E se o papel do dólar na economia mundial mudasse?',
    'O que são stablecoins? Como funcionam e os riscos',
    'Banco digital, fintech ou app de pagamento: a diferença',
    'O que é hiperinflação? Hungria, Zimbábue e Alemanha',
  ],
  es: [
    'Historia del oro: de una joya antigua a los mercados de hoy',
    'Pagos instantáneos: una historia global',
    'Crisis financieras en la historia: doce casos reales',
    'Reformas monetarias: ¿qué pasa cuando los países cambian su dinero?',
    'Benjamin Franklin y el interés compuesto: un plan de 200 años',
    'Por qué una subida del 20% no compensa una caída del 20%',
    'Hiperinflación alemana de 1923: ¿qué pasó con el poder adquisitivo?',
    '¿Y si cambiara el papel del dólar en la economía mundial?',
    '¿Qué son las stablecoins? Cómo funcionan y sus riesgos',
    'Banco digital, fintech o app de pago: la diferencia',
    '¿Qué es la hiperinflación? Hungría, Zimbabue y Alemania',
  ],
  de: [
    'Geschichte des Goldes: vom Schmuck bis zu heutigen Märkten',
    'Echtzeitzahlungen: eine weltweite Geschichte',
    'Finanzkrisen der Geschichte: zwölf wahre Fälle',
    'Währungsreformen: Was passiert, wenn Länder ihr Geld verändern?',
    'Benjamin Franklin und der Zinseszins: ein Plan für 200 Jahre',
    'Warum ein Plus von 20% ein Minus von 20% nicht ausgleicht',
    'Hyperinflation 1923 in Deutschland: Was geschah mit der Kaufkraft?',
    'Was wäre, wenn sich die Rolle des US-Dollars ändern würde?',
    'Was sind Stablecoins? Funktion und Risiken einfach erklärt',
    'Digitalbank, Fintech oder Bezahl-App: der Unterschied',
    'Was ist Hyperinflation? Ungarn, Simbabwe, Deutschland',
  ],
};
/** The llms.txt line: an English text outside the catalogue. */
const LLMS_LINE: Record<StoryId, string> = {
  'monetary-reforms':
    'Brazil 1994, Argentina 2001-02 and Zimbabwe 2024, and what they show about money and plans, with sources',
  'franklin-compound-interest':
    "Benjamin Franklin's gift of 1790 to Boston and Philadelphia, and what interest on interest means, with sources",
  'growth-is-not-a-straight-line':
    'Why 20% down and 20% up is not back at the start, and how that differs from an agreed interest rate, with invented numbers and sources',
  'germany-hyperinflation-1923':
    'Daily life in Germany in 1923, when prices changed every day, and what purchasing power means, with sources and two archive photographs',
  'dollar-role-scenarios':
    'What the dollar does in the world, what has changed since 1971, and four imagined possibilities without dates or a forecast, with sources',
  stablecoins:
    'What stands behind a token that aims to be worth a dollar, who can exchange it, what it can cost and what can go wrong, with invented examples and sources',
  'phone-banking':
    'What stands behind the balance in a bank app, a digital bank, a fintech and a payment account, what it can cost and what happens if the company fails, with invented examples and sources',
  'hyperinflation-history':
    'Hyperinflation in Germany (1923), Hungary (1945–46) and Zimbabwe (2007–09), how people coped, how each one ended, and how it differs from a currency reform or a financial crisis, with sources',
};
const SRC = path.join(ROOT, 'apps/web/src');
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (f) => /\.tsx?$/.test(f) && !f.includes('__tests__')
);

describe('the set of stories', () => {
  it.each(SUPPORTED_LOCALES)('should have search titles that say what each page has in %s', (l) => {
    const { ui: _ui, ...stories } = texts(l, 'stories');
    const own = Object.values(stories as Record<string, { searchTitle: string }>);
    const titles = [
      ...['gold-history', 'payment-history', 'financial-crises'].map(
        (ns) => texts(l, ns).page.searchTitle
      ),
      ...own.map((s) => s.searchTitle),
    ];
    expect(titles).toEqual(SEARCH_TITLES[l]);
  });

  it('should be counted rightly where the site describes itself', () => {
    const words = ['five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
    const count = (n: number) => words[n - 5];
    const timelines = LIBRARY_STORIES.length - STORY_CARDS.length;
    expect(timelines).toBe(4);
    const llms = read('apps/web/public/llms.txt').toLowerCase();
    expect(llms).toContain(`and ${count(LIBRARY_STORIES.length)} stories about`);
    expect(llms).toContain(
      `${count(LIBRARY_STORIES.length)} stories: four timelines and ${count(STORY_CARDS.length)} articles`
    );
  });

  it('should be the same in the registry, the Learn cards and the routes', () => {
    const ids = Object.keys(STORIES);
    expect(STORY_CARDS.map((c) => c.id)).toEqual(ids);
    const routes = sources
      .filter((f) => f.endsWith('page.tsx'))
      .flatMap((f) => read(`apps/web/src/${f}`).match(/<StoryPage id="([^"]+)"/)?.[1] ?? []);
    expect(routes.sort()).toEqual([...ids].sort());
  });

  it('should stay on the server: no browser code reads the registry, and the article is not browser code', () => {
    const client = (f: string) => /^\s*['"]use client['"]/m.test(read(`apps/web/src/${f}`));
    const reads = sources.filter((f) =>
      /^import (?!type)[^;]*from ['"](@\/lib\/stories|\.)\/registry['"]/m.test(
        read(`apps/web/src/${f}`)
      )
    );
    const own = reads.filter((f) => /stories|StoryArticle|Stor(y|ies)/.test(f));
    expect(own.length).toBeGreaterThan(1);
    expect(own.filter(client)).toEqual([]);
    expect(
      sources.filter((f) => f.startsWith('components/Pages/StoryArticle/')).filter(client)
    ).toEqual([]);
  });

  it('should not reach browser code through another file either (the way is printed)', () => {
    const registry = (_: string, f?: string) => !!f && /lib\/stories\/registry\.ts$/.test(f);
    expect(leaks(sourceFiles, readSource, registry)).toEqual([]);
    // It sees one planted two files away from Gold's page.
    const page = path.join(SRC, 'components/Pages/GoldHistory/GoldHistoryPage.tsx');
    const data = path.join(SRC, 'lib/gold-history/data.ts');
    const planted = (f: string) =>
      f === page
        ? "'use client';\nimport { goldEvents } from '@/lib/gold-history/data';"
        : f === data
          ? "import { STORIES } from '@/lib/stories/registry';"
          : '';
    expect(leaks([page], planted, registry)).toHaveLength(1);
    // The same for every timeline's page.
    const pages = sources.filter((f) =>
      /components\/Pages\/\w+History\/\w+HistoryPage\.tsx$/.test(f)
    );
    expect(pages.length).toBeGreaterThanOrEqual(3);
    for (const f of pages) expect(sourceFiles, f).toContain(path.join(SRC, f));
  }, 20_000);
});

describe.each(Object.keys(STORIES) as StoryId[])('story page %s', (id) => {
  const story = STORIES[id];

  it('should have a page of its own that names this story twice: metadata and article', () => {
    const page = read(`apps/web/src/app/[locale]/(landing)${story.path}/page.tsx`);
    expect(page.match(/'([a-z0-9-]+)',\n\s+\(isValidLocale/)?.[1]).toBe(id);
    expect(page).toContain(`<StoryPage id="${id}"`);
    // The root layout reads the request's language for <html lang>.
    expect(page).toContain("export const dynamic = 'force-dynamic'");
  });

  it.each(SUPPORTED_LOCALES)('should publish its own search and share texts in %s', async (l) => {
    const { title, searchTitle, description } = texts(l, 'stories')[id];
    expect(title.length).toBeLessThanOrEqual(65);
    expect(searchTitle.length).toBeGreaterThanOrEqual(15);
    expect(searchTitle.length).toBeLessThanOrEqual(l === 'en' ? 65 : 80);
    expect(searchTitle).not.toBe(title);
    expect(description.length).toBeGreaterThanOrEqual(50);
    expect(description.length).toBeLessThanOrEqual(170);
    const meta = await generateStoryMetadata(id, l);
    expect(meta.title).toBe(searchTitle);
    // The shared link keeps the story's own title.
    expect([meta.openGraph?.title, meta.twitter?.title]).toEqual([title, title]);
    expect(meta.description).toBe(description);
    expect(JSON.stringify(meta.openGraph)).toContain(`/api/og/${story.ogType}?locale=${l}`);
    expect(String(meta.alternates?.canonical)).toMatch(new RegExp(`/${l}${story.path}$`));
  });

  it.each(SUPPORTED_LOCALES)('should show the same title and text on its Learn card in %s', (l) => {
    const card = texts(l, 'learn').stories[id];
    const own = texts(l, 'stories')[id];
    expect([card.title, card.body, card.kicker]).toEqual([own.title, own.description, own.format]);
    expect(STORY_CARDS.find((c) => c.id === id)?.href).toBe(story.path);
  });

  it('should be in the English fallback, the share card, the sitemap and llms.txt', () => {
    const en = texts('en', 'stories')[id];
    const seo = PAGE_SEO_CONFIG[`learn/${id}`];
    expect([seo.title, seo.description]).toEqual([en.searchTitle, en.description]);
    const sitemap = read('apps/web/src/app/sitemap.ts');
    expect(sitemap).toContain(`'${story.path}': '${story.ogType}'`);
    expect(sitemap).toMatch(new RegExp(`'${story.path}': 0\\.\\d`));
    expect(read('apps/web/public/llms.txt')).toContain(
      `[${en.title}](https://diboas.com/en${story.path}): ${LLMS_LINE[id]}
`
    );
  });

  it('should be checked by the accessibility, speed, title and breadcrumb audits', () => {
    for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
      for (const l of ['en', 'de'])
        expect(read(file), file).toContain(`http://localhost:3000/${l}${story.path}"`);
    expect(read('tests/e2e/stories.spec.ts')).toMatch(new RegExp(`^  '?${id}'?: \\{$`, 'm'));
    for (const spec of ['pageTitles', 'breadcrumbs'])
      expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain(`'${story.path}'`);
  });
});
