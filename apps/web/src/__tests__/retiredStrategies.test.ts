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
 *   any of the four languages, with no exemption: `vsBankSavings`, exempt under P34, was reworded
 *   by P36 (DR-2026-12-29-webapp-p35-p36-founder-answers) and is scanned like every other answer;
 *   its old sentence is a positive control below (P36 G4);
 * - in the protocols page's own fallbacks: a strategy noun or the old "where your money works" line.
 *
 * Every rule has a negative control below ("Strategic partnerships", "MicroStrategy", a fee row
 * keyed `fees.rows.strategies.diboas`) and a positive one taken from the removed texts.
 */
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

/**
 * Look-alike characters are normalised first, as the GENIUS wall does (its audit found a real U+2011
 * inside "Digital-Dollar"): invisible format characters go, any white space is one space, and the
 * non-breaking and other look-alike hyphens become "-".
 */
function normalise(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013]/g, '-');
}

/**
 * The ten retired names (and the "Yield Maximizer" id of the removed protocol data), in any case,
 * written apart, hyphenated (German) or as one word, British spelling included.
 */
const NAMES =
  /safe[ -]?harbou?r|stable[ -]?growth|goal[ -]?keeper|steady[ -]?progress|patient[ -]?builder|balanced[ -]?builder|steady[ -]?compounder|wealth[ -]?accelerator|full[ -]?harvest|full[ -]?throttle|yield[ -]?maximi[sz]er/i;
/** The ids, compared without case or underscores: `safeHarbor`, `SafeHarbor`, `SAFE_HARBOR`. */
const IDS = new Set([
  'safeharbor',
  'stablegrowth',
  'goalkeeper',
  'steadyprogress',
  'patientbuilder',
  'balancedbuilder',
  'steadycompounder',
  'wealthaccelerator',
  'fullharvest',
  'fullthrottle',
  'yieldmaximizer',
]);
const isId = (text: string) => IDS.has(text.replace(/_/g, '').toLowerCase());
const KEBAB_IDS =
  /(^|[^\w-])(safe-harbor|stable-growth|goal-keeper|steady-progress|patient-builder|balanced-builder|steady-compounder|wealth-accelerator|full-harvest|full-throttle|yield-maximizer)(?![\w-])/i;
/** The removed page's path (not `/strategies-x`, not `/strategy`). */
const PATH = /\/strategies(?![\w-])/i;
const ROUTE = /\bROUTES\.STRATEGIES\b/;

/**
 * A strategy noun in each language, German compounds included ("diBoaS-Wachstumsstrategien");
 * the adjectives (strategic, estratégica, strategisch) and "MicroStrategy" pass.
 */
const STRATEGY = String.raw`(?:\bstrateg(?:y|ies)\b|\bestrat[ée]gias?\b|strategien?\b)`;
/**
 * What a claim that diBoaS strategies use a protocol is made of, in the four languages: the verbs
 * and phrases of the texts P34 removed (each family has a positive control below, quoted from the
 * removed texts), plus the forms an audit showed would slip past ("rely on", "invest in",
 * "allocates", "puts your money").
 */
const USE = String.raw`(?:\b(?:use|uses|used|using|utili[sz]es?|utili[sz]ed|rel(?:y|ies|ied) on|invest(?:s|ed|ing)? in|allocat\w*|puts? (?:your )?money|built on|run on|handles?|held|holds?|holding|behind|adjust\w*|positions?|usam|usamos|usa|usan|usado|usados|usada|usadas|usando|utiliza|utilizam|utilizan|utilizamos|utilizado|utilizados|utilizada|utilizadas|construídas|construidas|cuida|cuidamos|gestiona|gestionamos|mantener\w*|ajust\w*|posição|posições|posición|posiciones|por trás de|detrás de|nutzen|nutzt|genutzt|verwendet|verwenden|eingesetzt|einsetzen|setzt|setzen|aufgebaut|basieren|basiert|übernimmt|übernehmen|handhabt|bauen|baut|hält|gehalten|passen|anpassen|angepasst|hinter|Position(?:en)?)\b)`;
/** A strategy noun and one of those in one sentence, up to 150 characters apart, in either order. */
const USE_CLAIM = new RegExp(
  String.raw`${STRATEGY}[^.!?\n]{0,150}${USE}|${USE}[^.!?\n]{0,150}${STRATEGY}`,
  'i'
);
const claims = (text: string) => USE_CLAIM.test(normalise(text));
const STRATEGY_NOUN = new RegExp(STRATEGY, 'i');
const MONEY_WORKS =
  /money works|dinheiro trabalha|dinero trabaja|Geld arbeitet|protocols we use|protocolos que usamos|Protokolle, die wir nutzen|connects you/i;

/** Pendle's programme term: exempt by key, exactly one mention per locale. */
const PENDLE_KEY = 'cards.pendle.details.regulatory';
/**
 * P36 G4: the sentences P34 left in `vsBankSavings` (exempt then) and P36 rewrote. The use-claim
 * rule must catch each of them, so the answer needs no exemption to stay honest.
 */
const OLD_GENERAL_ANSWER: Record<(typeof LOCALES)[number], string> = {
  en: 'diBoaS strategies use automated lending and staking systems.',
  'pt-BR': 'As estratégias do diBoaS usam sistemas automatizados de empréstimo e staking.',
  es: 'Las estrategias de diBoaS usan sistemas automatizados de préstamo y staking.',
  de: 'Die Strategien von diBoaS nutzen automatisierte Verleih- und Staking-Systeme.',
};

const rel = (file: string) => relative(REPO, file).split(sep).join('/');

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
    if (ts.isIdentifier(node) && isId(node.text)) found.push(`${where(node)} id ${node.text}`);
    if (ts.isPropertyAccessExpression(node) && ROUTE.test(node.getText(sf)))
      found.push(`${where(node)} ${node.getText(sf)}`);
    const pieces: string[] = [];
    if (ts.isStringLiteralLike(node)) pieces.push(node.text);
    if (ts.isTemplateExpression(node))
      pieces.push([node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join('x'));
    if (ts.isJsxText(node)) pieces.push(node.text);
    for (const raw of pieces) {
      const piece = normalise(raw);
      if (NAMES.test(piece)) found.push(`${where(node)} name "${piece}"`);
      if (KEBAB_IDS.test(piece)) found.push(`${where(node)} id "${piece}"`);
      if (isId(piece)) found.push(`${where(node)} id "${piece}"`);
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

// Parses every source file once per scanning test, like its sibling guard: under the coverage
// run's load that takes longer than the default 5 s (CI's own lesson, 5.902 follow-up).
describe(
  'RETIRED-SURFACES-1 · the retired strategies stay off the website (P34)',
  { timeout: 30_000 },
  () => {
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
            for (const [path, raw] of strings(JSON.parse(readFileSync(full, 'utf8')), '')) {
              const text = normalise(raw);
              if (PATH.test(text)) hits.push(`${rel(full)} ${path} (path)`);
              const names = text.match(new RegExp(NAMES.source, 'gi')) ?? [];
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
        const text = normalise(readFileSync(join(pub, f), 'utf8'));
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
            if (claims(text)) hits.push(`${ns} ${path}`);
        expect(hits).toEqual([]);
        // P36 G4: the old exempt sentence is caught, so no exemption is needed (or can hide one).
        expect(claims(OLD_GENERAL_ANSWER[l]), OLD_GENERAL_ANSWER[l]).toBe(true);
      }
    );

    it.each(LOCALES)('should keep every %s protocols text free of a strategy noun', (l) => {
      for (const [path, raw] of strings(catalogue(l, 'protocols'), '')) {
        const text = normalise(raw);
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
          if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) texts.push(normalise(node.text));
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
        "const t = 'a safe port for your savings';",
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
        // the audit's bypasses: casing, one word, look-alike space and hyphen, a zero-width split
        "const n = 'SAFE HARBOR';",
        "const n = 'SafeHarbor';",
        "const n = 'Safe\u00a0Harbor';",
        "const n = 'Safe\u2011Harbor';",
        "const n = 'Safe\u200bHarbor';",
        "const n = 'Goalkeeper plan';",
        'const k = { safeHarbor: 1 };',
        'const k = { SAFE_HARBOR: 1 };',
        'const k = { SafeHarbor: 1 };',
        "const id = 'wealth-accelerator';",
        "const id = 'fullHarvest';",
        "const id = 'yieldMaximizer';",
        "const h = ['', locale, 'strategies'].join('/');",
      ])
        expect(probe(bad).length, bad).toBeGreaterThan(0);
    });

    it('should tell a use claim from a general sentence (both directions)', () => {
      for (const ok of [
        'Being listed does not mean diBoaS uses them.',
        'Strategic partnerships with Circle and Stellar Development Foundation',
        'Parcerias estratégicas com Circle',
        'Strategische Partnerschaften mit Circle',
        'MicroStrategy uses bitcoin as a treasury reserve.',
        // whereMoneyGoes, first paragraph: the product's general, conditional description, which the
        // plan keeps as it is; "move through" is deliberately not a use word.
        'When you choose a strategy, funds may move through established protocols.',
      ])
        expect(claims(ok), ok).toBe(false);
      // One sentence of each family P34 removed, quoted from the texts at its parent commit.
      for (const bad of [
        'Used in diBoaS growth strategies.',
        'Our strategies currently use 6 of them.',
        'Each diBoaS strategy uses specific protocols suited to its risk level and goals.',
        'In diBoaS strategies the position is designed to be held as sUSDS on Arbitrum.',
        'The protocols behind every strategy are listed on this page.',
        'For serious exploits we remove the protocol from our list and adjust any affected strategies.',
        'diBoaS handles all protocol interactions on your behalf when you choose a strategy.',
        'diBoaS strategies are built on top of these systems.',
        'Cada estratégia do diBoaS usa protocolos específicos.',
        'Sim, os usamos em nossas estratégias.',
        'O diBoaS cuida de todas as interações com os protocolos quando você escolhe uma estratégia.',
        'Os protocolos por trás de cada estratégia estão listados nesta página.',
        'Usado en varias estrategias de crecimiento de diBoaS.',
        'Sí, los usamos en nuestras estrategias.',
        'En las estrategias de diBoaS, la posición está pensada para mantenerse en sUSDS.',
        'Eliminamos el protocolo de nuestra lista y ajustamos las estrategias afectadas.',
        'Wird in diBoaS-Wachstumsstrategien eingesetzt.',
        'Jede diBoaS-Strategie nutzt bestimmte Protokolle.',
        'diBoaS-Strategien bauen auf diesen Systemen auf.',
        'Die Protokolle hinter jeder Strategie sind auf dieser Seite aufgelistet.',
        // forms no removed text used, which an audit showed would otherwise slip past
        'Our strategies rely on Aave.',
        'Each strategy invests in Sky.',
        'The strategy allocates to Aave and Compound.',
        'The\u00a0strategy puts your money into Aave.',
      ])
        expect(claims(bad), bad).toBe(true);
      for (const bad of [
        'Where Your Money Works',
        'Onde seu dinheiro trabalha',
        'Wo dein Geld arbeitet',
      ])
        expect(bad, bad).toMatch(MONEY_WORKS);
    });
  }
);
