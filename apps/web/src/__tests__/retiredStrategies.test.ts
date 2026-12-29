/**
 * ⛑ RETIRED-SURFACES-1 guard 11 · the retired strategies stay off the website (plan P34; register
 * `5.1136`).
 *
 * On 2026-12-29 the founder retired the ten named strategies from the website: `/strategies` was
 * deleted with its namespace, components and config, and its addresses answer a permanent redirect
 * to the home page (`next.config.js`, pinned in `lib/__tests__/removedRouteRedirects.test.ts`).
 * This guard fails when anything brings them back:
 *
 * - in code (read with the TypeScript parser, so comments never count): a strategy's name in any
 *   language form ("Safe Harbor", German "Safe-Harbor"), its camelCase or kebab-case id (as a string
 *   or an identifier), a `/strategies` path, the `strategies` namespace or a `strategies.` key, or
 *   `ROUTES.STRATEGIES`;
 * - in every catalogue except btc-history's three (synced from btc-history, never edited here): a
 *   strategy's name or a `/strategies` path. Named exemption by key, pinned to one mention per
 *   locale: Pendle's "Safe Harbor Agreement" (`protocols.json` `cards.pendle.details.regulatory`),
 *   a real term of Pendle's security programme, not the retired strategy;
 * - in the public text files (`llms.txt`, `robots.txt`): a name or the path;
 * - in the protocols, FAQ and Help catalogues: a claim that diBoaS strategies use a protocol, in
 *   any of the four languages. Named exemption, pinned to its exact text: `vsBankSavings`, one of
 *   the four general answers the plan leaves as they are (its own register row, opened with the
 *   plan's approval); an edit to it fails until it is ruled on again;
 * - in the protocols page's own fallbacks: a strategy noun or the old "where your money works" line.
 *
 * Every rule has a negative control below ("Strategic partnerships", "MicroStrategy", a fee row
 * keyed `fees.rows.strategies.diboas`) and a positive one taken from the removed texts.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import { parseSource } from '@diboas/test-support';
import { describe, expect, it } from 'vitest';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';

const WEB = join(__dirname, '../..');
const SRC = join(WEB, 'src');
const REPO = join(WEB, '../..');
const TRANSLATIONS = join(REPO, 'packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/** The ten retired names, written as each locale wrote them (German hyphenates). */
const NAMES =
  /Safe[ -]Harbor|Stable[ -]Growth|Goal[ -]Keeper|Steady[ -]Progress|Patient[ -]Builder|Balanced[ -]Builder|Steady[ -]Compounder|Wealth[ -]Accelerator|Full[ -]Harvest|Full[ -]Throttle/;
const CAMEL_IDS = new Set([
  'safeHarbor',
  'stableGrowth',
  'goalKeeper',
  'steadyProgress',
  'patientBuilder',
  'balancedBuilder',
  'steadyCompounder',
  'wealthAccelerator',
  'fullHarvest',
  'fullThrottle',
]);
const KEBAB_IDS =
  /(^|[^\w-])(safe-harbor|stable-growth|goal-keeper|steady-progress|patient-builder|balanced-builder|steady-compounder|wealth-accelerator|full-harvest|full-throttle)(?![\w-])/;
/** The removed page's path (not `/strategies-x`, not `/strategy`). */
const PATH = /\/strategies(?![\w-])/i;
const ROUTE = /\bROUTES\.STRATEGIES\b/;

/** A strategy noun in each language; the adjectives (strategic, estratégica, strategisch) pass. */
const STRATEGY = String.raw`(?:strateg(?:y|ies)|estratégias?|estrategias?|Strategien?)`;
const USE = String.raw`(?:use|uses|used|using|usam|usa|usado|usados|usada|usadas|usan|usando|nutzen|nutzt|genutzt|verwendet|verwenden|built on|construídas|construidas|aufgebaut)`;
/** "diBoaS strategies use X", "used in diBoaS strategies": a strategy noun and a use verb in one sentence. */
const USE_CLAIM = new RegExp(
  String.raw`\b${STRATEGY}\b[^.\n]{0,60}\b${USE}\b|\b${USE}\b[^.\n]{0,60}\b${STRATEGY}\b`,
  'i'
);
const STRATEGY_NOUN = new RegExp(String.raw`\b${STRATEGY}\b`, 'i');
const MONEY_WORKS =
  /money works|dinheiro trabalha|dinero trabaja|Geld arbeitet|protocols we use|protocolos que usamos|Protokolle, die wir nutzen|connects you/i;

/** Pendle's programme term: exempt by key, exactly one mention per locale. */
const PENDLE_KEY = 'cards.pendle.details.regulatory';
/** `vsBankSavings`: left as it is by plan P34, exempt by its exact text (first 16 hex of SHA-256). */
const GENERAL_ANSWER_KEY = 'items.vsBankSavings.answer';
const GENERAL_ANSWER_PINS: Record<(typeof LOCALES)[number], string> = {
  en: 'd5df939791a37ed7',
  'pt-BR': '1fb8a8cab49d6df9',
  es: 'd03ebbbbf79b8d9a',
  de: '87a9404421a78784',
};

const rel = (file: string) => relative(REPO, file).split(sep).join('/');
const sha16 = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules' || name === 'fixtures') continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec|stories)\.tsx?$/.test(name))
      out.push(full);
  }
  return out;
}

function strings(value: unknown, path: string, out: Array<[string, string]> = []) {
  if (typeof value === 'string') out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, path, out));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out);
  return out;
}

const catalogue = (locale: string, ns: string) =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${ns}.json`), 'utf8')) as unknown;

/** Every string, template piece, JSX text and identifier a source file holds that names a strategy. */
function scan(file: string, text = readFileSync(file, 'utf8')): string[] {
  const found: string[] = [];
  const sf = parseSource(text, file);
  const where = (node: ts.Node) =>
    `${rel(file)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && CAMEL_IDS.has(node.text))
      found.push(`${where(node)} id ${node.text}`);
    if (ts.isPropertyAccessExpression(node) && ROUTE.test(node.getText(sf)))
      found.push(`${where(node)} ${node.getText(sf)}`);
    const pieces: string[] = [];
    if (ts.isStringLiteralLike(node)) pieces.push(node.text);
    if (ts.isTemplateExpression(node))
      pieces.push([node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join('x'));
    if (ts.isJsxText(node)) pieces.push(node.text);
    for (const piece of pieces) {
      if (NAMES.test(piece)) found.push(`${where(node)} name "${piece}"`);
      if (KEBAB_IDS.test(piece)) found.push(`${where(node)} id "${piece}"`);
      if (CAMEL_IDS.has(piece)) found.push(`${where(node)} id "${piece}"`);
      if (PATH.test(piece)) found.push(`${where(node)} path "${piece}"`);
      if (piece.startsWith('strategies.')) found.push(`${where(node)} key "${piece}"`);
    }
    // The bare word is a namespace or a path segment only where it is loaded or joined: an array
    // (`load(['strategies'])`, `['', locale, 'strategies'].join('/')`), a call's argument
    // (`useTranslations('strategies')`), a template or a `+`. The home page's fee row keeps the id
    // `id: 'strategies'` (a property value; out of P34's scope, a negative control below).
    if (ts.isStringLiteralLike(node) && node.text === 'strategies') {
      const p = node.parent;
      if (
        ts.isArrayLiteralExpression(p) ||
        ts.isCallExpression(p) ||
        ts.isTemplateSpan(p) ||
        (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.PlusToken)
      )
        found.push(`${where(node)} namespace or segment "strategies"`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

const FILES = [
  ...walk(SRC),
  join(WEB, 'middleware.ts'),
  ...walk(join(REPO, 'packages/email/src')),
  ...walk(join(REPO, 'packages/i18n/src')),
];

describe('RETIRED-SURFACES-1 · the retired strategies stay off the website (P34)', () => {
  it('should walk the code that could name one (the scan is not vacuous)', () => {
    const seen = FILES.map(rel);
    expect(seen.length).toBeGreaterThan(400);
    for (const part of ['apps/web/src/components/', 'apps/web/src/config/', 'packages/i18n/src/'])
      expect(
        seen.some((f) => f.startsWith(part)),
        part
      ).toBe(true);
  });

  it('should find no name, id, path, namespace or route of a retired strategy in the code', () => {
    expect(FILES.flatMap((f) => scan(f))).toEqual([]);
  });

  it('should keep the removed page out of the SEO page list', () => {
    expect(Object.keys(PAGE_SEO_CONFIG)).not.toContain('strategies');
    expect(Object.keys(PAGE_SEO_CONFIG)).toContain('protocols');
  });

  it("should keep a retired strategy's name out of every catalogue but Pendle's one key", () => {
    const hits: string[] = [];
    const pendle: Record<string, string[]> = {};
    let read = 0;
    const visit = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) visit(full);
        else if (name.endsWith('.json') && !name.startsWith('btc-history-')) {
          read += 1;
          const isProtocols = name === 'protocols.json';
          for (const [path, text] of strings(JSON.parse(readFileSync(full, 'utf8')), '')) {
            if (PATH.test(text)) hits.push(`${rel(full)} ${path} (path)`);
            const names = text.match(new RegExp(NAMES.source, 'g')) ?? [];
            if (names.length === 0) continue;
            if (isProtocols && path === PENDLE_KEY) pendle[rel(full)] = names;
            else hits.push(`${rel(full)} ${path}`);
          }
        }
      }
    };
    visit(TRANSLATIONS);
    expect(read).toBeGreaterThan(100);
    expect(hits).toEqual([]);
    // The exemption is pinned: Pendle's text names "Safe Harbor" once per locale, and nothing else.
    expect(pendle).toEqual(
      Object.fromEntries(
        LOCALES.map((l) => [
          `packages/i18n/translations/${l}/protocols.json`,
          [l === 'de' ? 'Safe-Harbor' : 'Safe Harbor'],
        ])
      )
    );
  });

  it('should keep the namespace unregistered and its files deleted', () => {
    const src = join(REPO, 'packages/i18n/src');
    expect(readFileSync(join(src, 'config.ts'), 'utf8')).not.toMatch(/'strategies'/);
    expect(readFileSync(join(src, 'translations-map.ts'), 'utf8')).not.toMatch(/strategies/);
    for (const l of LOCALES)
      expect(() => statSync(join(TRANSLATIONS, l, 'strategies.json')), l).toThrow();
  });

  it('should keep the public text files free of a name or the path', () => {
    const pub = join(WEB, 'public');
    const files = readdirSync(pub).filter((f) => f.endsWith('.txt'));
    expect(files).toContain('llms.txt');
    for (const f of files) {
      const text = readFileSync(join(pub, f), 'utf8');
      expect(text, f).not.toMatch(NAMES);
      expect(text, f).not.toMatch(PATH);
    }
  });

  it.each(LOCALES)(
    'should claim nowhere in the %s protocols, FAQ and Help texts that diBoaS strategies use a protocol',
    (l) => {
      const hits: string[] = [];
      for (const ns of ['protocols', 'faq', 'landing-help'])
        for (const [path, text] of strings(catalogue(l, ns), ''))
          if (USE_CLAIM.test(text)) {
            if (ns === 'faq' && path === GENERAL_ANSWER_KEY) {
              expect(sha16(text), `${l} ${path} changed: rule on it again`).toBe(
                GENERAL_ANSWER_PINS[l]
              );
            } else hits.push(`${ns} ${path}`);
          }
      expect(hits).toEqual([]);
    }
  );

  it.each(LOCALES)('should keep every %s protocols text free of a strategy noun', (l) => {
    for (const [path, text] of strings(catalogue(l, 'protocols'), '')) {
      expect(text, path).not.toMatch(STRATEGY_NOUN);
      expect(text, path).not.toMatch(MONEY_WORKS);
    }
  });

  it("should keep the protocols page's own fallbacks free of a strategy noun or a use claim", () => {
    const files = [
      'apps/web/src/app/[locale]/(landing)/protocols/page.tsx',
      'apps/web/src/components/Pages/Protocols/sections/ProtocolsGridSection.tsx',
    ];
    for (const f of files) {
      const sf = parseSource(readFileSync(join(REPO, f), 'utf8'), f);
      const texts: string[] = [];
      const visit = (node: ts.Node): void => {
        if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) texts.push(node.text);
        ts.forEachChild(node, visit);
      };
      visit(sf);
      expect(texts.length, f).toBeGreaterThan(3);
      for (const t of texts) {
        expect(t, f).not.toMatch(STRATEGY_NOUN);
        expect(t, f).not.toMatch(MONEY_WORKS);
      }
    }
    const seo = PAGE_SEO_CONFIG.protocols;
    for (const t of [seo.title, seo.description, ...seo.keywords]) {
      expect(t).not.toMatch(STRATEGY_NOUN);
      expect(t).not.toMatch(MONEY_WORKS);
    }
  });

  /* Controls: what must NOT trip each rule, and what must (taken from the removed texts). */
  it('should tell a retired strategy from a lookalike in code (both directions)', () => {
    const probe = (code: string) => scan(join(SRC, 'probe.ts'), code);
    for (const ok of [
      "const t = 'Strategic partnerships with Circle';",
      "const t = 'MicroStrategy holds bitcoin';",
      "const t = 'Strategic Bitcoin Reserve';",
      "t('fees.rows.strategies.diboas');",
      "const row = { id: 'strategies', action: 'landing-b2c.fees.rows.strategies.action' };",
      "const a = '/strategies-explained';",
      "const a = '/learn/strategy';",
      '// a comment naming /strategies and Safe Harbor',
      "const t = 'a safe harbour for savings';",
    ])
      expect(probe(ok), ok).toEqual([]);
    for (const bad of [
      "const a = '/en/strategies';",
      'const a = `${base}/${locale}/strategies`;',
      "const a = '/strategies?utm_source=x';",
      'const h = ROUTES.STRATEGIES;',
      "load(['strategies']);",
      "const t = useTranslations('strategies');",
      "const h = '/' + 'strategies';",
      "const h = `/${locale}/${'strategies'}`;",
      "t('strategies.hero.title');",
      "const n = 'Safe Harbor';",
      "const n = 'Safe-Harbor-Strategie';",
      "const n = 'Full Throttle';",
      'const k = { safeHarbor: 1 };',
      "const id = 'wealth-accelerator';",
      "const id = 'fullHarvest';",
      "const h = ['', locale, 'strategies'].join('/');",
    ])
      expect(probe(bad).length, bad).toBeGreaterThan(0);
  });

  it('should tell a use claim from a general sentence (both directions)', () => {
    for (const ok of [
      'Being listed does not mean diBoaS uses them.',
      'Strategic partnerships with Circle and Stellar Development Foundation',
      'Parcerias estratégicas com Circle',
      'When you choose a strategy, funds may move through established protocols.',
      'Strategische Partnerschaften mit Circle',
    ])
      expect(ok, ok).not.toMatch(USE_CLAIM);
    for (const bad of [
      'Used in diBoaS growth strategies.',
      'Our strategies currently use 6 of them.',
      'Cada estratégia do diBoaS usa protocolos específicos.',
      'Usado en varias estrategias de crecimiento de diBoaS.',
      'Jede diBoaS-Strategie nutzt bestimmte Protokolle.',
      'diBoaS strategies are built on top of these systems.',
    ])
      expect(bad, bad).toMatch(USE_CLAIM);
    for (const bad of [
      'Where Your Money Works',
      'Onde seu dinheiro trabalha',
      'Wo dein Geld arbeitet',
    ])
      expect(bad, bad).toMatch(MONEY_WORKS);
  });
});
