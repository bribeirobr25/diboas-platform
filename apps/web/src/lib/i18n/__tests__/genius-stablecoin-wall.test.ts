/**
 * B2-5 — GENIUS-Act stablecoin/yield copy wall (regression guard).
 *
 * Rule (US GENIUS Act, signed 2025-07-18; CLO ruling in
 * docs/sandbox-app/CC_B1_B2_EXECUTION_LIST_2026-07-21.md §"CLO VERIFICATION"):
 * a payment stablecoin ("digital dollar" / USDC) must NEVER be described as
 * "earning" or "yielding." Returns come from the *strategy* (the DeFi position,
 * variable), never from *holding* the stablecoin. So an "earn/yield"-family word
 * must not sit within ~40 chars of a "digital dollar / USDC / stablecoin" token.
 *
 * The canonical wall phrasing (CLO-adopted): "the returns come from the
 * strategy, not from holding the dollars."
 *
 * This guard fails the build on any NEW pairing, EXCEPT the explicit allow-list below: named
 * protocol-mechanism texts (each with the founder decision that admits it) and one sentence that
 * states no return is guaranteed. The 2026-07-21 transcreation-pending and disclaimer entries are
 * gone: the strings were rewritten (2026-11-11), not exempted.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fillScenarioCopy } from '@/lib/compound-interest/scenarioCopy';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { findRenderedText, stripComments } from '@diboas/test-support';
import { OG_TRANSLATIONS } from '../../../app/api/og/share/ogTranslations';

const TRANSLATIONS_DIR = join(__dirname, '../../../../../../packages/i18n/translations');
const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;

/**
 * The patterns live in ONE file both walls read (this one and the apps/sandbox mirror), so
 * they cannot drift (register `5.749`). Widened 2026-11-04: hyphenated "digital-dollar",
 * pt-BR "dólares digitais" and German inflected forms ("digitalen Dollar", "Digital-Dollar"),
 * which the old `digital dollar` missed while live strings paired them with "yield"/"Rendite".
 */
const PATTERNS = JSON.parse(
  readFileSync(join(__dirname, '../../../../../../config/genius-wall-patterns.json'), 'utf8')
) as { earn: string; earnNear: string; stable: string };
const EARN = PATTERNS.earn;
const STABLE = PATTERNS.stable;
/**
 * The growth nouns and "bonus" (`earnNear`) count only inside the 40-character window, never in
 * GENIUS-COMBO-1, which has no window (founder D2, `DR-2026-11-17-p9-genius-lexicon-decisions`):
 * they are also everyday labels, such as the Growth strategy category.
 */
const EARN_IN_WINDOW = `${EARN}|${PATTERNS.earnNear}`;
// `s`: a line break inside a string must not hide a pairing (2026-11-11).
const PAIRING = new RegExp(
  `(?:${EARN_IN_WINDOW}).{0,40}(?:${STABLE})|(?:${STABLE}).{0,40}(?:${EARN_IN_WINDOW})`,
  'is'
);
// Look-alike spaces and hyphens (a no-break space inside "dólar digital", U+2011 inside
// "Digital-Dollar") are normalised before every test, in both walls (2026-11-12 audit).
function normalise(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\u00A0\u202F\u2007]/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013]/g, '-');
}
const pairs = (s: string): boolean => PAIRING.test(normalise(s));

/** `${locale}::${namespace}::${keyPath}` — CLO-scoped (2026-07-21 inventory). */
/**
 * `${locale}::${namespace}::${keyPath}` → the first 16 hex characters of the sha256 of the exact
 * text that was ruled on. A ruled exception is pinned to its WORDING, not its key: an edit to
 * an exempted string fails until someone rules on the new text (2026-11-12 audit: a breach
 * added inside the long `ptbr.trust.body` passed while it was exempt by key).
 */
const ALLOW: ReadonlyMap<string, string> = new Map([
  // Ethena: how a synthetic dollar is made, set against stablecoins (a comparison, not a claim).
  ['en::protocols::cards.ethena.description', '17a1f1ca91f5f7b3'],
  ['es::protocols::cards.ethena.description', '0b95f0af613812b0'],
  ['de::protocols::cards.ethena.description', 'e4fec3878bf12207'],
  ['pt-BR::protocols::cards.ethena.description', 'b0fd067eb42d3628'],
  // Aave/Compound: a distinct mechanism (lending USDC to borrowers) with its condition (variable
  // rate), the education LC-RR-01 allows (founder 2026-11-11, DR-2026-11-11-market-cleanup-c2-
  // decisions B).
  ['en::strategies::protocols.items.aaveV3.summary', '718ee624dc6f7627'],
  ['en::strategies::protocols.items.compoundV3.summary', '9c26c2dfb1448204'],
  ['es::strategies::protocols.items.aaveV3.summary', 'd5ad4bea38b3c2a0'],
  ['es::strategies::protocols.items.compoundV3.summary', 'edb818636acc35dd'],
  ['de::strategies::protocols.items.aaveV3.summary', '26c716cd694d044f'],
  ['de::strategies::protocols.items.compoundV3.summary', 'b48c0e8745374e1b'],
  ['pt-BR::strategies::protocols.items.aaveV3.summary', 'a2846f2d34d6fd23'],
  ['pt-BR::strategies::protocols.items.compoundV3.summary', '86c257aafa4859a2'],
  // Sky's row (W-D2 PR B, `5.935`): education under LC-RR-01-01 (D3, DR-2026-11-17 W-D; the
  // founder's written yes on these exact texts, then his merge). It pairs only through "sUSDS", the
  // rate token; it says "Holding USDS alone pays nothing". The card, label, asset and year carry no
  // exception (they do not pair); SKY-EDU-1 (`skyEducation.test.ts`) pins them all.
  ['en::strategies::protocols.items.skySsr.summary', '198e0bdaa70738f4'],
  ['es::strategies::protocols.items.skySsr.summary', 'c817b2d68819356e'],
  ['de::strategies::protocols.items.skySsr.summary', '16a29cc20302b47c'],
  ['pt-BR::strategies::protocols.items.skySsr.summary', '7d5eabb6f2f937a2'],
  // A negation: "Não existe retorno garantido." then, after a paragraph break, "Dólar digital, …".
  ['pt-BR::landing-b2c::ptbr.trust.body', '975b5cd29fb0c489'],
]);
const fingerprint = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16);

/**
 * The text as a reader is served it (5.730): the page loader fills `{scenario…}` slots, and a slot
 * is ~20 characters longer than the rate it becomes, so a pairing can be too far apart in the raw
 * catalogue and within reach once served (9th audit). The wall reads both; it only widens.
 */
function served(leaf: string, locale: string): string {
  return fillScenarioCopy({ leaf }, locale).leaf;
}

function walkStrings(
  value: unknown,
  keyPath: string,
  fn: (leaf: string, path: string) => void
): void {
  if (typeof value === 'string') return fn(value, keyPath);
  if (Array.isArray(value)) return value.forEach((v, i) => walkStrings(v, `${keyPath}[${i}]`, fn));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walkStrings(v, keyPath ? `${keyPath}.${k}` : k, fn);
  }
}

/**
 * Every translation file of a locale, subfolders included (`legal/*.json` were never scanned
 * before 2026-10-30, register `5.725`: a strengthening of the wall, never a relaxation).
 */
function translationFiles(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.json'))
    .sort();
}

/* 5.904: each case reads a whole corpus (every catalogue file of a locale, or every TS/TSX file
   under apps/web/src). Measured: pt-BR 1.9 s alone, 4.0 s with coverage and every workspace
   running at once, 7.9 s in the 2026-11-11 all-workspace run, where it failed the 5 s default.
   A covenant guard must not fail for want of time on a busy runner. */
describe('B2-5 — GENIUS-Act stablecoin/yield copy wall', { timeout: 30_000 }, () => {
  it('should scan every translation file, the legal pages included, in every locale', () => {
    for (const locale of LOCALES) {
      const files = translationFiles(join(TRANSLATIONS_DIR, locale));
      expect(files, locale).toContain('legal/privacy.json');
      expect(files, locale).toContain('common.json');
    }
  });

  for (const locale of LOCALES) {
    it(`should not pair earn/yield with a stablecoin token outside the allow-list (${locale})`, () => {
      const dir = join(TRANSLATIONS_DIR, locale);
      const unlisted: string[] = [];
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        walkStrings(json, '', (leaf, path) => {
          const pairing = pairs(leaf) || pairs(served(leaf, locale));
          const id = `${locale}::${ns}::${path}`;
          if (pairing && ALLOW.get(id) !== fingerprint(leaf)) {
            unlisted.push(`${locale}::${ns}::${path} — "${leaf}"`);
          }
        });
      }
      expect(unlisted, 'new stablecoin-earns pairing (see the GENIUS wall guard)').toEqual([]);
    });
  }

  it('should read the text as served: a scenario slot never hides a pairing (positive control)', () => {
    const planted = 'Conservative: earn {scenarioConservative} for anyone holding USDC';
    expect(pairs(planted)).toBe(false); // the raw catalogue text alone evades the window
    expect(pairs(served(planted, 'en'))).toBe(true); // what the reader would see is caught
  });

  /**
   * Code literals too (`5.749`): user-facing text also lives in TS/TSX (SEO constants, JSON-LD
   * fallbacks, share images), and the catalogue scan never saw it. Story files are scanned
   * too. No exception exists: the two dead `protocolsData.ts` descriptions that once needed
   * one were deleted (`5.755`).
   */
  const WEB_SRC = join(__dirname, '../../..');
  const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

  it('should not pair earn/yield with a stablecoin token in any TS/TSX string literal under apps/web/src', () => {
    const found: string[] = [];
    const files = (readdirSync(WEB_SRC, { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => /\.tsx?$/.test(f) && !/(__tests__|\.test\.)/.test(f));
    expect(files.length).toBeGreaterThan(300);
    for (const file of files) {
      for (const m of readFileSync(join(WEB_SRC, file), 'utf8').matchAll(LITERAL)) {
        const text = m[0].slice(1, -1);
        if (pairs(text)) found.push(`${file} — "${text.slice(0, 120)}"`);
      }
    }
    expect(found, 'a code literal pairs earn/yield with a stablecoin token').toEqual([]);
  });

  /**
   * JSX text (`5.921`(a), C2-S G7). Text between tags is not a string literal, so the scan above
   * never saw `<p>Your digital dollar earns…</p>` (a planted one passed, W-B audit). It is read
   * through the Practice app's COPY-3 reader (`findRenderedText`, moved to `@diboas/test-support`
   * so both apps share one implementation), on comment-stripped source (`5.623`), and tested with
   * this wall's own `pairs`. The reader also returns aria-label, title, placeholder and alt
   * values, which the literal scan already reads; reading them twice only widens.
   * Scope limit (the reader's, stated in it): JSX prose wrapped across several lines is not read.
   */
  const ANY_TEXT = /[\s\S]/;
  const renderedPairings = (source: string, file: string): string[] =>
    findRenderedText(stripComments(source, file), ANY_TEXT)
      .filter((m) => pairs(m.text))
      .map((m) => `${file}:${m.line} (${m.context}) — "${m.text.slice(0, 120)}"`);

  it('should not pair earn/yield with a stablecoin token in any rendered JSX text under apps/web/src', () => {
    const files = (readdirSync(WEB_SRC, { recursive: true }) as string[])
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => f.endsWith('.tsx') && !/(__tests__|\.test\.)/.test(f));
    expect(files.length).toBeGreaterThan(200);
    const found = files.flatMap((f) => renderedPairings(readFileSync(join(WEB_SRC, f), 'utf8'), f));
    expect(found, 'rendered JSX text pairs earn/yield with a stablecoin token').toEqual([]);
  });

  it('should catch a pairing written as JSX text, not a literal (positive control)', () => {
    const planted =
      'export const P = () => (\n  <p className="x">Your digital dollar earns 5% a year</p>\n);\n';
    expect([...planted.matchAll(LITERAL)].some((m) => pairs(m[0].slice(1, -1)))).toBe(false);
    expect(renderedPairings(planted, 'planted.tsx')).toHaveLength(1);
  });

  it('allow-list has no stale entries (every entry still matches the pairing)', () => {
    const stale: string[] = [];
    const seen = new Set<string>();
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        walkStrings(json, '', (leaf, path) => {
          const id = `${locale}::${ns}::${path}`;
          if (ALLOW.has(id) && (pairs(leaf) || pairs(served(leaf, locale)))) seen.add(id);
        });
      }
    }
    for (const id of ALLOW.keys()) if (!seen.has(id)) stale.push(id);
    expect(
      stale,
      'a ruled exception no longer pairs: its wording was changed or fixed. Do not just delete the entry; record the new wording or the fix with its decision.'
    ).toEqual([]);
  });
});

/**
 * ICU plural/select branches (`5.921`(c), C2-S G7). The catalogue holds 62 strings with
 * `{x, plural|select|selectordinal, …}` blocks, and the other branches between two words can
 * push a pairing past the 40-character window: "Your USDC {n, plural, one {…a long branch…}
 * other {earns}}" never pairs as one string, yet a reader shown the `other` branch reads "Your USDC
 * earns". Each branch is therefore checked as prefix + branch + suffix (`#` read as a number),
 * IN ADDITION to the whole string, never instead of it: the covenant only widens.
 * A small brace-matching expander, not the ICU parser: the web app does not declare
 * `@formatjs/icu-messageformat-parser`, and adding it re-resolved 250 lockfile lines. If a string
 * cannot be parsed, it yields no variants and the whole-string check still stands.
 */
const ICU_COMPLEX = /^\s*[\w.]+\s*,\s*(plural|select|selectordinal)\s*,([\s\S]*)$/;
const ICU_CAP = 512;
function matchBrace(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}
function icuOptions(body: string): string[] | null {
  const out: string[] = [];
  let i = body.replace(/^\s*offset:\s*\d+/, (m) => ' '.repeat(m.length)).search(/\S/);
  while (i >= 0 && i < body.length) {
    const open = body.indexOf('{', i);
    if (open < 0) return body.slice(i).trim() ? null : out;
    const close = matchBrace(body, open);
    if (close < 0) return null;
    out.push(body.slice(open + 1, close));
    const next = body.slice(close + 1).search(/\S/);
    i = next < 0 ? -1 : close + 1 + next;
  }
  return out;
}
/** Every reading of a string with one branch chosen per block; [] when it has no block. */
function icuBranches(s: string, budget = { left: ICU_CAP }): string[] {
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    const close = matchBrace(s, i);
    if (close < 0) return [];
    const m = ICU_COMPLEX.exec(s.slice(i + 1, close));
    if (!m) {
      i = close;
      continue;
    }
    const options = icuOptions(m[2]);
    if (!options || options.length === 0) return [];
    const prefix = s.slice(0, i);
    const rest = s.slice(close + 1);
    const tails = icuBranches(rest, budget);
    const out: string[] = [];
    for (const option of options) {
      const filled = m[1] === 'select' ? option : option.replace(/#/g, '5');
      const inner = icuBranches(filled, budget);
      for (const body of inner.length ? inner : [filled])
        for (const tail of tails.length ? tails : [rest]) {
          if (budget.left-- <= 0) return out;
          out.push(prefix + body + tail);
        }
    }
    return out;
  }
  return [];
}

describe('5.921(c) — every ICU branch is read as the reader sees it', { timeout: 30_000 }, () => {
  it('should find no pairing inside any plural/select branch, in any locale', () => {
    let withBranches = 0;
    const found: string[] = [];
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir)) {
        const ns = file.replace(/\.json$/, '');
        walkStrings(JSON.parse(readFileSync(join(dir, file), 'utf8')), '', (leaf, path) => {
          const variants = icuBranches(leaf);
          if (variants.length === 0) return;
          withBranches++;
          const id = `${locale}::${ns}::${path}`;
          if (ALLOW.get(id) === fingerprint(leaf)) return;
          for (const v of variants)
            if (pairs(v) || pairs(served(v, locale))) found.push(`${id} — "${v.slice(0, 140)}"`);
        });
      }
    }
    expect(
      withBranches,
      'the corpus of strings with branches (a floor: never read zero)'
    ).toBeGreaterThanOrEqual(40);
    expect(found, 'an ICU branch pairs earn/yield with a stablecoin token').toEqual([]);
  });

  it('should expand branches, nesting and # the way a reader is shown them', () => {
    expect(icuBranches('{mode, select, lumpSum {Valor único} other {Aporte mensal}}')).toEqual([
      'Valor único',
      'Aporte mensal',
    ]);
    expect(icuBranches('a {n, plural, =0 {none} one {# item} other {# items}} b')).toEqual([
      'a none b',
      'a 5 item b',
      'a 5 items b',
    ]);
    expect(icuBranches('{a, select, x {X{n, plural, one {1} other {N}}} other {O}}!')).toEqual([
      'X1!',
      'XN!',
      'O!',
    ]);
    expect(icuBranches('plain {name} text')).toEqual([]);
    expect(icuBranches('{n, plural, offset:1 one {a} other {b}}')).toEqual(['a', 'b']);
  });

  it('should catch a pairing only one branch carries (positive control)', () => {
    const planted =
      'Your USDC {n, plural, one {stays exactly as it is on any given day, nothing more} other {earns}}';
    expect(pairs(planted)).toBe(false);
    expect(icuBranches(planted).some(pairs)).toBe(true);
  });
});

/**
 * Text outside the catalogue and apps/web/src (`5.921`(b), C2-S G7). Each source is read in full;
 * each has a floor, so a moved folder or an empty read fails instead of passing on nothing.
 *   - The /market template library (`scripts/market-refresh/templates`): the weekly copy is these
 *     templates with their slots filled, so each template is tested raw AND with every `{slot}`
 *     filled with a rate ("5%"), the way `served` fills a scenario slot: a slot must never hide a
 *     pairing. The per-week output itself is NOT read (it changes every week; it is the templates
 *     filled with numbers and the signal labels, which are read here).
 *   - The two static editorial files under `data/market/shared` (methodology, product
 *     disclaimer): written by hand, never by the pipeline.
 *   - `packages/email/src` and `packages/defi/src` string literals (tests excluded), and
 *     `apps/web/public/llms.txt` as a whole (the pattern spans line breaks).
 */
const REPO_ROOT = join(__dirname, '../../../../../..');
const fillSlots = (s: string): string => s.replace(/\{[^{}]+\}/g, '5%');
const jsonPairings = (file: string, fill: boolean): string[] => {
  const found: string[] = [];
  walkStrings(JSON.parse(readFileSync(join(REPO_ROOT, file), 'utf8')), '', (leaf, path) => {
    if (pairs(leaf) || (fill && pairs(fillSlots(leaf))))
      found.push(`${file} :: ${path} — "${leaf.slice(0, 120)}"`);
  });
  return found;
};
const sourceFiles = (dir: string, ext: RegExp): string[] =>
  (readdirSync(join(REPO_ROOT, dir), { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => ext.test(f) && !/(__tests__|\.test\.)/.test(f))
    .map((f) => `${dir}/${f}`);
const SOURCE_LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const literalPairings = (file: string): string[] =>
  [...readFileSync(join(REPO_ROOT, file), 'utf8').matchAll(SOURCE_LITERAL)]
    .map((m) => m[0].slice(1, -1))
    .filter((text) => pairs(text))
    .map((text) => `${file} — "${text.slice(0, 120)}"`);

describe('5.921(b) — the wall reads the files outside the catalogue', { timeout: 30_000 }, () => {
  const TEMPLATES = sourceFiles('apps/web/scripts/market-refresh/templates', /\.json$/);
  const EDITORIAL = [
    'apps/web/data/market/shared/methodology.json',
    'apps/web/data/market/shared/product-disclaimer.json',
  ];

  it('should find no pairing in the /market template library, raw or with its slots filled', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(7);
    expect(TEMPLATES.flatMap((f) => jsonPairings(f, true))).toEqual([]);
  });

  it('should find no pairing in the static editorial files under data/market/shared', () => {
    expect(EDITORIAL.flatMap((f) => jsonPairings(f, false))).toEqual([]);
  });

  it('should find no pairing in the email templates or the defi package (string literals)', () => {
    const email = sourceFiles('packages/email/src', /\.tsx?$/);
    const defi = sourceFiles('packages/defi/src', /\.tsx?$/);
    expect(email.length).toBeGreaterThanOrEqual(8);
    expect(defi.length).toBeGreaterThanOrEqual(25);
    expect([...email, ...defi].flatMap(literalPairings)).toEqual([]);
  });

  it('should find no pairing in llms.txt', () => {
    const text = readFileSync(join(REPO_ROOT, 'apps/web/public/llms.txt'), 'utf8');
    expect(text.length).toBeGreaterThan(500);
    expect(pairs(text)).toBe(false);
  });

  it('should catch a pairing a template slot would complete (positive control)', () => {
    const planted = 'USDC supply {mom} a year';
    expect(pairs(planted)).toBe(false);
    expect(pairs(fillSlots(planted))).toBe(true);
  });

  it('should read the protocol name "Compound V<n>" as a name and the verb as a claim (P9 note)', () => {
    expect(pairs('Compound V3 lends USDC to borrowers at a variable rate')).toBe(false);
    expect(pairs('Compound.finance lists USDC markets')).toBe(false);
    expect(pairs('your USDC compounds every block')).toBe(true);
  });
});

/**
 * POSITIVE CONTROLS (audits 2026-11-05): the patterns live in `config/genius-wall-patterns.json`,
 * and a narrowed pattern used to pass every test above (nothing pairs today, so a weaker regex
 * still finds nothing). `config/genius-wall-controls.json` lists every concrete form the patterns
 * name — each stable form with "earns", each earn form with "USDC" — plus whole breaches found in
 * reviews, so narrowing any form fails. The sandbox mirror reads the same file. The lists have
 * floors, so deleting a control fails too. Out of reach: a rewrite that keeps every listed form
 * but drops an unlisted one — CODEOWNERS on both files notifies, it does not require a review.
 *
 * 2026-11-17 (register 5.811, 5.958; requirement LC-RR-01-01 and DR-2026-11-17-p9-genius-lexicon-
 * decisions): each earn and earnNear form is tested in three positions, so a boundary narrowed at
 * either side fails; a multi-word form without a digit also across a line break; rate notations
 * after "5%", "5% " and "5 % ". Every earn form and rate notation must ALSO match `earn` alone,
 * with no window: GENIUS-COMBO-1 reads `earn` only, so a word moved to the window-only list would
 * leave COMBO silently (P9 code review). Replacing a control (rather than deleting it) is caught
 * by `scripts/check-genius-controls-grow.mjs` in CI, not here.
 */
const CONTROLS = JSON.parse(
  readFileSync(join(__dirname, '../../../../../../config/genius-wall-controls.json'), 'utf8')
) as {
  stableForms: string[];
  earnForms: string[];
  rateForms: string[];
  earnNearForms: string[];
  nonEarnForms: string[];
  breaches: string[];
  windowChars: number;
};
const inThreePositions = (form: string): string[] => [
  `USDC ${form}.`,
  `${form}: USDC`,
  `(${form}) USDC`,
];
const RATE_PREFIXES = ['5%', '5% ', '5 % '] as const;
const ratedForms = (form: string): string[] => RATE_PREFIXES.map((p) => `${p}${form}`);
const acrossALineBreak = (form: string): string[] =>
  form.includes(' ') && !/\d/.test(form) ? [`USDC ${form.replace(/ /g, '\n')}.`] : [];
const GENIUS_POSITIVE_CONTROLS: readonly string[] = [
  ...CONTROLS.stableForms.map((form) => `${form} earns`),
  ...CONTROLS.earnForms.flatMap(inThreePositions),
  ...CONTROLS.earnForms.flatMap(acrossALineBreak),
  ...CONTROLS.rateForms.flatMap(ratedForms).flatMap(inThreePositions),
  ...CONTROLS.earnNearForms.flatMap(inThreePositions),
  ...CONTROLS.breaches,
  // The window, past the 40th character, in both orders: exactly `windowChars` between the two
  // matched words (the window counts from the END of the match, so the earn word is "earn").
  `${'Some long introduction. '.repeat(3)}USDC${'.'.repeat(CONTROLS.windowChars)}earns`,
  `${'Some long introduction. '.repeat(3)}earn${'.'.repeat(CONTROLS.windowChars)}USDC`,
];

describe('B2-5 — the wall still catches every known breach (positive controls)', () => {
  it('should keep every control list at or above its floor when the fixture is read', () => {
    // Floors at the current counts (2026-11-17, P9): narrowing the pattern and deleting its
    // controls in one edit must also lower these, in both walls (W-B review proved the gap at 14/14).
    expect(CONTROLS.stableForms.length).toBeGreaterThanOrEqual(44);
    expect(CONTROLS.earnForms.length).toBeGreaterThanOrEqual(387);
    expect(CONTROLS.rateForms.length).toBeGreaterThanOrEqual(37);
    expect(CONTROLS.earnNearForms.length).toBeGreaterThanOrEqual(14);
    expect(CONTROLS.nonEarnForms.length).toBeGreaterThanOrEqual(11);
    expect(CONTROLS.breaches.length).toBeGreaterThanOrEqual(107);
    expect(CONTROLS.windowChars).toBeGreaterThanOrEqual(40);
  });

  it('should hold no duplicate control when the fixture is read', () => {
    for (const list of [
      CONTROLS.stableForms,
      CONTROLS.earnForms,
      CONTROLS.rateForms,
      CONTROLS.earnNearForms,
      CONTROLS.nonEarnForms,
      CONTROLS.breaches,
    ]) {
      const lower = list.map((x) => x.toLowerCase());
      expect(new Set(lower).size).toBe(lower.length);
    }
  });

  it('should keep every look-alike out of the earn forms when the fixture is read', () => {
    const earn = new Set(CONTROLS.earnForms.map((x) => x.toLowerCase()));
    expect(CONTROLS.nonEarnForms.filter((x) => earn.has(x.toLowerCase()))).toEqual([]);
  });

  it.each(GENIUS_POSITIVE_CONTROLS)(
    'should flag "%s" when the shared pattern is applied',
    (sample) => {
      expect(pairs(sample)).toBe(true);
    }
  );

  const EARN_ALONE = new RegExp(`(?:${EARN})`, 'i');
  const NEAR_ALONE = new RegExp(`(?:${PATTERNS.earnNear})`, 'i');

  // GENIUS-COMBO-1 reads `earn` with no window: every earn form and rate notation must match it
  // alone, or moving a word into the window-only list would drop it from COMBO with every
  // pairing test still green (P9 code review, LC-RR-01-01).
  it.each([...CONTROLS.earnForms, ...CONTROLS.rateForms.flatMap(ratedForms)])(
    'should match the windowless earn list with "%s" when GENIUS-COMBO-1 reads it',
    (form) => {
      expect(EARN_ALONE.test(normalise(form))).toBe(true);
    }
  );

  // D2: the growth nouns and "bonus" pair inside the window (above) but never match `earn` alone,
  // so GENIUS-COMBO-1, which reads `earn` with no window, does not flag a "Growth" category label.
  it.each(CONTROLS.earnNearForms)(
    'should not match the windowless earn list with "%s" when D2 holds',
    (form) => {
      expect(EARN_ALONE.test(normalise(form))).toBe(false);
    }
  );

  // D4 (founder, DR-2026-11-17-p9-genius-lexicon-decisions): look-alikes the lexicon must never
  // match. The growth nouns are also window-only words (D2), so they are held to `earn` alone; every
  // other look-alike to `earn` AND `earnNear`, so a widening put into either list that starts
  // flagging "Erwachsene" or the Compound protocol fails. Reword the copy or ask the founder to
  // rule; never narrow.
  const nearForms = new Set(CONTROLS.earnNearForms.map((x) => x.toLowerCase()));
  it.each(CONTROLS.nonEarnForms)(
    'should not match the lexicon with the look-alike "%s" when D4 holds',
    (form) => {
      const lists = nearForms.has(form.toLowerCase()) ? [EARN_ALONE] : [EARN_ALONE, NEAR_ALONE];
      for (const list of lists)
        expect(
          list.test(normalise(form)),
          'reword the copy or ask the founder to rule; never narrow the pattern'
        ).toBe(false);
    }
  );
});

/**
 * Sixth audit (2026-11-05): the share-image texts live in TypeScript
 * (`app/api/og/share/ogTranslations.ts`), outside the catalogues this wall walks, and they say
 * "Held in digital dollars". Every one of them, functions rendered, is held to the same rule.
 */
describe('B2-6 — the share-image texts carry no earn/stablecoin pairing', () => {
  const texts = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (typeof value === 'function') {
      const fn = value as (arg: number | string) => string;
      return [fn(1), fn(5), fn('Ana')];
    }
    if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
    return [];
  };

  it('should render every share-image text and find no pairing in any locale', () => {
    const all = texts(OG_TRANSLATIONS);
    // Non-vacuity, pinned exactly (P13 PR-2, 2026-11-20): every locale renders the same texts,
    // and the total is the measured count. It was "more than 80" until the calculator card's
    // texts were deleted with Dream Mode (84 → 76); an exact pin is stricter than the old floor:
    // a lost text, a skipped locale or an emptied walk fails. Adding a text updates this number.
    const locales = Object.keys(OG_TRANSLATIONS);
    expect(locales.sort()).toEqual(['de', 'en', 'es', 'pt-BR']);
    const perLocale = locales.map(
      (l) => texts(OG_TRANSLATIONS[l as keyof typeof OG_TRANSLATIONS]).length
    );
    expect(new Set(perLocale).size).toBe(1);
    expect(all.length).toBe(76);
    expect(all.filter((t) => pairs(t))).toEqual([]);
  });

  it('should flag a planted share-image pairing (positive control)', () => {
    expect(pairs('Your money earning in digital dollars over 5 years')).toBe(true);
  });
});

/**
 * GENIUS-COMBO-1 (register 5.812, founder 2026-11-11): the wall above reads one string at a
 * time, but a reader sees strings TOGETHER. "Conservador (7%)" + " em dólar digital" + a tooltip
 * about "retorno" passed every per-string check while the screen paired a return with the
 * digital dollar. Each group below is the set of catalogue strings one component renders side by
 * side (bound to the component by a source read, so a group cannot drift from the screen). A
 * group fails when an earn word and a stablecoin word occur ANYWHERE in it: co-occurrence, not a
 * 40-character window, so the join separator cannot change the answer. Slots are filled as
 * served. Out of scope, recorded: the protocol table (the named education exception above). The
 * currency chart's screen-reader sentences name no stablecoin since W-D2 (D8: "a diBoaS strategy");
 * `STABLE_ON_TOOLS` below and CURRENCY-BASIS-1 (`currencyBasis.test.ts`) hold them.
 */
describe('GENIUS-COMBO-1 — strings rendered together carry no earn/stablecoin pairing', () => {
  // `earn` only: the window-only `earnNear` words never count across strings (D2).
  const EARN_ANY = new RegExp(`(?:${EARN})`, 'i');
  const STABLE_ANY = new RegExp(`(?:${STABLE})`, 'i');
  // Plan §3.5: a stablecoin word next to an earn OR a rate word. "Conservador (7%) em dólar
  // digital" + a tooltip about "taxas" pairs a rate with the stablecoin without any earn word.
  const RATE_ANY = /\b(?:rates?|taxas?|tasas?|tipos?|zins\w*|zinss[äa]tze?)\b|\d\s?%/i;
  const pairsInGroup = (texts: readonly string[]): boolean => {
    const joined = normalise(texts.join(' \u2016 '));
    return STABLE_ANY.test(joined) && (EARN_ANY.test(joined) || RATE_ANY.test(joined));
  };
  const SECTIONS = join(__dirname, '../../../components/Sections');
  const catalogue = (locale: string, ns: string): unknown =>
    JSON.parse(readFileSync(join(TRANSLATIONS_DIR, locale, `${ns}.json`), 'utf8'));
  const leaf = (locale: string, id: string): string => {
    const [ns, path] = id.split(':') as [string, string];
    const value = path
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        catalogue(locale, ns)
      );
    if (typeof value !== 'string') throw new Error(`${locale} ${id} is not a string`);
    return served(value, locale);
  };

  type Group = { name: string; file: string; uses: string[]; ids: string[] };
  const SCENARIOS = ['conservative', 'historical', 'optimistic'] as const;
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const GROUPS: Group[] = [
    {
      name: 'currency result: eyebrow + caption + note',
      file: 'CurrencyDepreciationCalculator/CurrencyDepreciationCalculator.tsx',
      uses: ["t('resultMoment.eyebrow')", "t('output.diboasLabel')", "t('output.diboasNote'"],
      ids: [
        'tools-currency-depreciation:resultMoment.eyebrow',
        'tools-currency-depreciation:output.diboasLabel',
        'tools-currency-depreciation:output.diboasNote',
      ],
    },
    {
      name: 'currency result (US dollar): eyebrow + caption + note',
      file: 'CurrencyDepreciationCalculator/CurrencyDepreciationCalculator.tsx',
      uses: ["t('resultMoment.eyebrowUsd')", "t('output.diboasLabel')", "t('output.diboasNote'"],
      ids: [
        'tools-currency-depreciation:resultMoment.eyebrowUsd',
        'tools-currency-depreciation:output.diboasLabel',
        'tools-currency-depreciation:output.diboasNote',
      ],
    },
    {
      name: 'idle cash result: eyebrow + caption + equal-rate note',
      file: 'IdleCashCalculator/IdleCashCalculator.tsx',
      uses: ["t('resultMoment.eyebrow')", "t('output.diboasLabel')", "t('output.differenceZero'"],
      ids: [
        'tools-idle-cash:resultMoment.eyebrow',
        'tools-idle-cash:output.diboasLabel',
        'tools-idle-cash:output.differenceZero',
      ],
    },
    {
      name: 'emergency fund: conservative label + tooltip',
      file: 'EmergencyFundCalculator/EmergencyFundCalculator.tsx',
      uses: ["tShared('scenarios.conservative')", "tShared('scenarios.conservativeTooltip')"],
      ids: ['tools-shared:scenarios.conservative', 'tools-shared:scenarios.conservativeTooltip'],
    },
    ...SCENARIOS.flatMap((s): Group[] => [
      {
        name: `compound interest, retirement, goal savings: ${s} label + tooltip`,
        file: 'CompoundInterestCalculator/variants/CalculatorDefault/CalculatorOutputs.tsx',
        uses: [
          `learn-compound-interest.calculator.output${cap(s)}`,
          `tools-shared.scenarios.${s}Tooltip`,
        ],
        ids: [
          `learn-compound-interest:calculator.output${cap(s)}`,
          `tools-shared:scenarios.${s}Tooltip`,
        ],
      },
      {
        name: `time to target: ${s} label + tooltip`,
        file: 'TimeToTargetCalculator/TimeToTargetCalculator.tsx',
        uses: ['tShared(`scenarios.${key}`)', 'tShared(`scenarios.${key}Tooltip`)'],
        ids: [`tools-shared:scenarios.${s}`, `tools-shared:scenarios.${s}Tooltip`],
      },
      {
        name: `money jobs: ${s} label`,
        file: 'MoneyJobsCalculator/MoneyJobsCalculator.tsx',
        uses: ['tShared(`scenarios.${row.scenario}`)'],
        ids: [`tools-shared:scenarios.${s}`],
      },
    ]),
  ];

  it.each(GROUPS)('should bind "$name" to the component that renders it', ({ file, uses }) => {
    const src = readFileSync(join(SECTIONS, file), 'utf8');
    for (const use of uses) expect(src, use).toContain(use);
  });

  it('should find no stablecoin word beside an earn or rate word in any rendered group, in all four locales', () => {
    const failing: string[] = [];
    let checked = 0;
    for (const locale of LOCALES) {
      for (const g of GROUPS) {
        checked += 1;
        if (pairsInGroup(g.ids.map((id) => leaf(locale, id)))) failing.push(`${locale}: ${g.name}`);
      }
    }
    // A dropped locale cannot pass quietly (W-B review): every group, every locale.
    expect(LOCALES).toEqual(['en', 'pt-BR', 'es', 'de']);
    expect(checked).toBe(4 * GROUPS.length);
    expect(failing).toEqual([]);
  });

  /**
   * The groups above are hand lists, so a NEW string beside them (the old " em dólar digital"
   * suffix put back as its own key, say) would not be in any group (W-B review). Every tool
   * catalogue string that names a stablecoin is therefore a closed, named list: a new one fails
   * here until someone rules on it. Each entry carries its reason.
   */
  const STABLE_ON_TOOLS: Readonly<Record<string, string>> = {
    'tools-currency-depreciation::hero.subtitle':
      'decision A, kept again 2026-11-11 (DR w-b-signoff item 1): names the three things the tool compares; the card itself now says "A diBoaS strategy". Near-miss since 2026-11-17 (P9): "grow" / "crescer" / "crecer" / "wachsen" is now an earn word, 54–67 characters from the stablecoin word; a rewording ~15 characters shorter would pair',
    'tools-money-jobs::plan.brDollarLine':
      'reserve diversification, no earn or rate word in the string; it renders in the plan section below the rate table; kept by the founder 2026-11-11 (DR w-b-signoff item 2)',
  };
  it('should allow a stablecoin word in a tool catalogue only where it is named and reasoned', () => {
    const found: string[] = [];
    for (const locale of LOCALES) {
      const dir = join(TRANSLATIONS_DIR, locale);
      for (const file of translationFiles(dir).filter((f) =>
        /^(tools-|learn-compound-interest)/.test(f)
      )) {
        const ns = file.replace(/\.json$/, '');
        walkStrings(JSON.parse(readFileSync(join(dir, file), 'utf8')), '', (text, path) => {
          if (STABLE_ANY.test(normalise(text)) && !STABLE_ON_TOOLS[`${ns}::${path}`]) {
            found.push(`${locale}::${ns}::${path} — "${text.slice(0, 80)}"`);
          }
        });
      }
    }
    expect(found).toEqual([]);
  });

  // W-D2 (D8): an entry whose string no longer names a stablecoin in any locale is stale, and
  // stays a silent exemption unless it fails here (three went stale when D8's rewrites landed).
  it('should keep no tool entry whose string names no stablecoin in any locale', () => {
    const stale = Object.keys(STABLE_ON_TOOLS).filter((key) => {
      const [ns, path] = key.split('::');
      return !LOCALES.some((locale) => {
        let named = false;
        walkStrings(
          JSON.parse(readFileSync(join(TRANSLATIONS_DIR, locale, `${ns}.json`), 'utf8')),
          '',
          (text, at) => {
            if (at === path && STABLE_ANY.test(normalise(text))) named = true;
          }
        );
        return named;
      });
    });
    expect(stale).toEqual([]);
  });

  it("should find no pairing across a share image's headline and line (every tool, every locale)", () => {
    for (const locale of LOCALES) {
      const r = OG_TRANSLATIONS[locale].toolResult;
      for (const headline of [r.headline, ...Object.values(r.headlineByTool)]) {
        for (const years of [1, 5]) {
          expect(pairsInGroup([headline, r.subline(years)]), `${locale} ${headline}`).toBe(false);
        }
      }
    }
  });

  // Planted positives: the texts as they rendered before 2026-11-11. Each must fail, so a
  // weakened group check (a window again, a dropped locale) cannot pass unnoticed.
  it.each([
    [
      'pt-BR label + suffix + tooltip',
      [
        'Conservador (7%)',
        ' em dólar digital',
        'Faixa conservadora de retorno da estratégia no longo prazo',
      ],
    ],
    [
      'es label + suffix + tooltip',
      [
        'Conservador (7%)',
        ' en dólar digital',
        'Rango conservador de rendimiento de la estrategia a largo plazo',
      ],
    ],
    [
      'de label + suffix + tooltip',
      ['Konservativ (7%)', ' im Digital-Dollar', 'Konservative Bandbreite für Strategie-Renditen'],
    ],
    ['en note', ['7% historical strategy return, held in digital dollar']],
    ['pt-BR note', ['7% de retorno histórico da estratégia, mantido em dólar digital']],
    ['en eyebrow + caption', ['What your money really earns', 'Digital dollar at diBoaS']],
    ['pt-BR eyebrow + caption', ['O que seu dinheiro realmente rende', 'Dólar digital no diBoaS']],
    ['es eyebrow + caption', ['Lo que tu dinero realmente gana', 'Dólar digital en diBoaS']],
    ['de eyebrow + caption', ['Was dein Geld wirklich verdient', 'Digital-Dollar bei diBoaS']],
    ['words far apart in one group', ['What your money really earns', 'x'.repeat(200), 'USDC']],
    [
      'en label + suffix (a rate word only)',
      [
        'Conservative (7%)',
        ' in digital dollar',
        'An illustrative long-run assumption, based on the top-tier passive rates available in 2026.',
      ],
    ],
    [
      'es label + suffix (tipo only)',
      ['Conservador (7 %)', ' en dólar digital', 'basada en los mejores tipos pasivos'],
    ],
    [
      'de label + suffix (Zinssätze only)',
      ['Konservativ (7 %)', ' im Digital-Dollar', 'gestützt auf die besten passiven Zinssätze'],
    ],
    ['a percentage alone beside a stablecoin word', ['7 %', 'x'.repeat(80), 'USDC']],
    [
      "pt-BR label + suffix + today's tooltip (a rate word, no earn word)",
      [
        'Conservador (7%)',
        ' em dólar digital',
        'Uma hipótese ilustrativa de longo prazo para uma estratégia conservadora, baseada nas melhores taxas passivas disponíveis em 2026.',
      ],
    ],
  ])('should flag the planted group "%s"', (_name, texts) => {
    expect(pairsInGroup(texts)).toBe(true);
  });
});
