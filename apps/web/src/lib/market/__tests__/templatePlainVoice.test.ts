/**
 * PLAIN-VOICE-1: the generated /market sentences and the fixed page text keep the plain voice
 * (5.1133), and no sentence changes without its pin changing too. The pin holds the values, the
 * figures and a hash of the whole text, so a swapped "above" and "below" fails like a lost value.
 * Change a pin only for approved text: the failure prints the new one.
 *
 * Every assertion is about a RULE. Nothing here reads the week's data: the weekly run rewrites
 * those files, and a test that reads them would gate a release on whatever the week produced.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  composeStateDepth,
  composeStateLead,
  STATE_BEAT_ORDER,
} from '../../../../scripts/market-refresh/lib/state-lead.mjs';
import {
  composePlainSummary,
  renderWeeklyOpener,
} from '../../../../scripts/market-refresh/lib/plain-summary.mjs';
import { renderTemplate } from '../../../../scripts/market-refresh/lib/signal-slots.mjs';
import { ETF01_WEIGHT } from '../../../../scripts/market-refresh/lib/regime-engine.mjs';
import { MARKET_VIEWS, MM2_SCORE_FRAGMENT } from '../viewRegistry';
import { umbrellaCardModel } from '../umbrellaModel';
import BASELINE from './fixtures/plainVoiceBaseline.json';
import {
  figuresOf,
  LOCALES,
  PAGE_KEYS,
  pageStrings,
  ROOT,
  scoreEffects,
  slotsOf,
  TEMPLATE_DIR,
  templateStrings,
  type Locale,
  type VoiceString,
} from './plainVoiceStrings';

/** A technical name, said at most once in a paragraph. */
const TECHNICAL = /Stoch-RSI|\bRSI\b|\bEMA\b|\bSMA\b|\bM2\b|Treasury|Staatsanleihen/g;
function repeatedNames(text: string): string[] {
  const names = [...text.matchAll(TECHNICAL)].map((m) => m[0]);
  return names.filter((n, i) => names.indexOf(n) !== i);
}

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const tpl = (file: string) => readJson(join(TEMPLATE_DIR, file));
const VOICE = readJson(join(ROOT, 'config/market-voice-terms.json')) as {
  terms: Record<Locale, { term: string; sample: string }[]>;
  allLocales: { term: string; sample: string }[];
  raw: { name: string; pattern: string; flags: string; sample: string }[];
  adviceControls: { locale: Locale; sample: string }[];
  clean: string[];
};

const TEMPLATES = templateStrings();
const PAGES = pageStrings();
const ALL = [...TEMPLATES, ...PAGES];
const label = (s: VoiceString) => `${s.key} (${s.locale})`;
const shortHash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

/** Look-alike spaces, quotes and invisible characters, so none of them can hide a term. */
const norm = (s: string) =>
  s
    .normalize('NFC')
    .replace(/\u034F|[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u2019\u02BC]/g, "'")
    .replace(/\s+/g, ' ');
const compile = (source: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, 'iu');

function voiceFindings(text: string, locale: Locale): string[] {
  const t = norm(text);
  const found = [...VOICE.terms[locale], ...VOICE.allLocales]
    .map(({ term }) => t.match(compile(term))?.[0])
    .filter((m): m is string => Boolean(m));
  for (const { name, pattern, flags } of VOICE.raw) {
    if (new RegExp(pattern, flags).test(t)) found.push(name);
  }
  return found;
}

describe('PLAIN-VOICE-1 · what a rewording may not change', () => {
  const strings = BASELINE.strings as Record<string, Record<string, string>>;

  it('should cover exactly the pinned strings, so none is added or lost unseen', () => {
    expect(TEMPLATES.length).toBeGreaterThan(500);
    expect(Object.values(PAGE_KEYS).flat()).toHaveLength(67);
    expect([...new Set(ALL.map((s) => s.key))].sort()).toEqual(Object.keys(strings).sort());
    for (const key of Object.keys(strings)) {
      expect(ALL.filter((s) => s.key === key).map((s) => s.locale)).toEqual([...LOCALES]);
    }
  });

  it('should keep every string as pinned: its values, its figures and its exact words', () => {
    const drift = ALL.map((s) => {
      const now = `${slotsOf(s.text).join(',')}|${figuresOf(s.text, s.locale).join(',')}|${shortHash(s.text)}`;
      const pinned = strings[s.key]?.[s.locale];
      return now === pinned ? null : `${label(s)}: pinned "${pinned}", now "${now}"`;
    }).filter(Boolean);
    expect(drift).toEqual([]);
  });

  it('should use the same values in all four languages', () => {
    const uneven = Object.keys(strings).filter(
      (key) =>
        new Set(ALL.filter((s) => s.key === key).map((s) => slotsOf(s.text).join())).size !== 1
    );
    // The month's change in M2 is written with its sign everywhere except the English line.
    expect(uneven).toEqual(['state-beats.json:depth.MAC-03.freshSupportive']);
  });
});

describe('PLAIN-VOICE-1 · what a signal does to the score', () => {
  const WEIGHT_TWO = ['BTC-01', 'BTC-02', 'ETF-01'];
  const sentences = TEMPLATES.filter((s) => s.key.startsWith('signal-sentences.json:'));

  it('should name the signal weight when it scores, and no points otherwise', () => {
    expect(ETF01_WEIGHT).toBe(2);
    expect(sentences.length).toBe(112);
    for (const s of sentences) {
      const [id, state] = s.key.split(':')[1].split('.');
      const expected = state === 'ACTIVE' ? [WEIGHT_TWO.includes(id) ? 2 : 1] : [];
      expect(scoreEffects(s.text, s.locale), label(s)).toEqual(expected);
    }
  });

  it('should name the signal weight when a measure begins or stops adding points', () => {
    const changes = TEMPLATES.filter((s) => s.key.startsWith('week-story.json:points.'));
    expect(changes.length).toBe(24 * LOCALES.length); // 11 measures, both ways, and the short pair
    for (const s of changes) {
      const id = s.key.split('.')[2];
      const weight = WEIGHT_TWO.includes(id) ? 2 : 1;
      const named = scoreEffects(s.text, s.locale);
      expect(
        named.filter((n) => n !== weight),
        label(s)
      ).toEqual([]);
      if (weight === 2) expect(named, label(s)).toEqual([2]);
    }
  });
});

describe('PLAIN-VOICE-1 · wording', () => {
  it('should match every term to its own sample and leave real market phrasing alone', () => {
    for (const locale of LOCALES) {
      for (const { term, sample } of [...VOICE.terms[locale], ...VOICE.allLocales]) {
        expect(norm(sample), term).toMatch(compile(term));
      }
      for (const clean of VOICE.clean) {
        expect(voiceFindings(clean, locale), `${locale}: ${clean}`).toEqual([]);
      }
    }
    for (const { locale, sample } of VOICE.adviceControls) {
      expect(voiceFindings(sample, locale), sample).not.toEqual([]);
    }
    for (const { name, sample } of VOICE.raw) expect(voiceFindings(sample, 'de')).toContain(name);
    expect(voiceFindings('us\u00ADted', 'es')).not.toEqual([]);
  });

  it('should only ever grow the list', () => {
    const now = new Set([
      ...LOCALES.flatMap((l) => VOICE.terms[l].map((t) => shortHash(`${l}|${t.term}`))),
      ...VOICE.allLocales.map((t) => shortHash(`*|${t.term}`)),
      ...VOICE.raw.map((t) => shortHash(`raw|${t.pattern}|${t.flags}`)),
    ]);
    expect(BASELINE.termPins.length).toBeGreaterThanOrEqual(166);
    expect([...now].sort()).toEqual([...BASELINE.termPins].sort());
  });

  it('should carry no banned term, dash or emoji in any language', () => {
    const findings = ALL.flatMap((s) =>
      voiceFindings(s.text, s.locale).map((f) => `${label(s)}: "${f}" in "${s.text}"`)
    );
    expect(findings).toEqual([]);
  });

  it('should say a technical name at most once in every string', () => {
    const repeats = ALL.filter((s) => repeatedNames(s.text).length > 0).map(label);
    expect(repeats).toEqual([]);
  });

  it('should keep the page text free of banned jargon and of any stablecoin word', () => {
    // The jargon gate reads the templates and the generated data, not the page translations.
    const source = readFileSync(join(ROOT, 'scripts/check-market-data-jargon.mjs'), 'utf8');
    const list = source.slice(source.indexOf('const BANNED = ['), source.indexOf('];'));
    const banned = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(banned).toHaveLength(7);
    const jargon = new RegExp(`\\b(${banned.join('|')})\\b`, 'i');
    const stable = new RegExp(
      readJson(join(ROOT, 'config/genius-wall-patterns.json')).stable,
      'is'
    );
    expect('a stablecoin').toMatch(stable);
    for (const s of ALL) {
      expect(s.text, label(s)).not.toMatch(jargon);
      expect(s.text, label(s)).not.toMatch(stable);
    }
  });
});

/** "This week" and its forms: only a comparison with a run a week back may say it. */
const THIS_WEEK: Record<Locale, RegExp> = {
  en: /this week/i,
  'pt-BR': /(?:n?esta) semana/i,
  es: /esta semana/i,
  de: /diese[rn]? Woche/i,
};

/**
 * The longest composed paragraphs seen in the browser at 375 and 1440 px, in characters. Not a
 * pixel measure: past these lengths, look at the page again before raising the number.
 */
const VIEWED = { calm: 710, lead: 580, depth: 640 };

function expectWellFormed(text: string, context: string) {
  expect(text, context).not.toMatch(/[{}\u2014]| {2}|undefined|\( ?\)|\.\./);
  expect(text, context).toMatch(/^\p{Lu}.*\.$/u);
  expect(repeatedNames(text), `${context}: a technical name is repeated`).toEqual([]);
}

describe('PLAIN-VOICE-1 · the calm summary, composed', () => {
  const plainTpl = tpl('plain-summaries.json');
  const phrases = tpl('plain-phrases.json');
  const openers = tpl('weekly-openers.json');
  const IDS = Object.keys(phrases.watching).filter((k) => k !== '_comment');
  const REGIMES = Object.keys(plainTpl).filter((k) => k !== '_comment');
  const OPENER_KEYS = Object.keys(openers).filter((k) => k !== '_comment');
  const OPENERS = [
    [],
    ...['held', 'moveUp', 'moveDown', 'bandUp', 'bandDown'].map((k) => [k]),
    ...[
      'suspensionStart',
      'suspensionStartNoPoints',
      'pauseEnd',
      'pauseEndNoPoints',
      'readingMissing',
      'readingBack',
    ].flatMap((start) => ['othersHeld', 'othersUp', 'othersDown'].map((others) => [start, others])),
    ...['othersHeld', 'othersUp', 'othersDown'].flatMap((others) => [
      ['readingMissing', others, 'gapBandDown'],
      ['readingBack', others, 'gapBandUp'],
    ]),
  ];
  /** The band is named by the monthly sentence alone, never by the opener too. */
  const BAND_WORD =
    /hostil|feindlich|defensiv|neutral|constructiv|construtiv|konstruktiv|favorable|favorável|günstig/i;
  const bitcoin = MARKET_VIEWS.bitcoin;

  it('should exercise every opener', () => {
    expect([...new Set(OPENERS.flat())].sort()).toEqual([...OPENER_KEYS].sort());
    expect(REGIMES).toHaveLength(5);
    expect(IDS).toHaveLength(11);
  });

  it.each(LOCALES)('should read whole in %s for every band, week, opener and pair', (locale) => {
    const states = ['ACTIVE', 'INACTIVE'];
    for (const regimeCode of REGIMES) {
      for (let rotation = 0; rotation < 3; rotation += 1) {
        for (const [i, keys] of OPENERS.entries()) {
          const parts = keys.map((key) => ({ key, slots: { score: 5, prior: 4, points: 2 } }));
          const opener = renderWeeklyOpener(parts, openers, locale, 14);
          expect(opener).not.toMatch(BAND_WORD);
          for (const [j, id] of IDS.entries()) {
            // Every phrase appears first and second, in both states, across the loop.
            const other = IDS[(j + 1 + (i % (IDS.length - 1))) % IDS.length];
            const signals = [
              { id, state: states[(i + j) % 2], values: { gapPct: 0.1 } },
              { id: other, state: states[(i + rotation) % 2], values: { gapPct: 0.2 } },
            ];
            const text = composePlainSummary(
              {
                plainTpl,
                phrases,
                regimeCode,
                computedAt: `2026-12-${String(1 + rotation * 7).padStart(2, '0')}T02:00:00Z`,
                signals,
                opener,
              },
              locale
            );
            const context = `${regimeCode} ${rotation} ${keys.join('+')} ${id}/${other}`;
            expectWellFormed(text, context);
            expect(text.length, context).toBeLessThanOrEqual(VIEWED.calm);
            const card = umbrellaCardModel(bitcoin, {
              regime: {
                regime_code: regimeCode,
                score: 5,
                max_score: 14,
                summary: { plain: text },
                // The card of a week whose reading went missing or came back shows two sentences.
                ...(keys[0]?.startsWith('reading') && { coverage: { reading_gap: {} } }),
              },
            } as never).lines.join(' ');
            expect(card.length, `${context}: the card is a fragment: "${card}"`).toBeGreaterThan(
              25
            );
            expect(card, context).toMatch(/(?:\p{Ll}{2}|\d)\.$/u);
          }
        }
      }
    }
  });
});

describe('PLAIN-VOICE-1 · the Backdrop lead, composed', () => {
  const stateTpl = tpl('state-beats.json');
  const signalLabels = tpl('signal-labels.json');
  const STATES = ['ACTIVE', 'INACTIVE'];
  const combos = STATES.flatMap((a) => STATES.flatMap((b) => STATES.map((c) => [a, b, c])));
  const byId = (states: string[], anchor = '2026-12-18') =>
    Object.fromEntries(STATE_BEAT_ORDER.map((id, i) => [id, { id, state: states[i], anchor }]));
  const aWeekBefore = (states: string[]) => byId(states, '2026-12-11');

  it('should say "this week" only for a move of the week, or a week the ETF record could not give', () => {
    const says = TEMPLATES.filter((s) => THIS_WEEK[s.locale].test(s.text)).map((s) => s.key);
    expect(says.length).toBeGreaterThan(0);
    for (const key of says)
      expect(key).toMatch(
        /^(?:weekly-openers|state-beats\.json:beat\..*\.moved|signal-sentences\.json:ETF-01\.UNAVAILABLE)/
      );
  });

  it.each(LOCALES)('should read whole in %s in the depth, for every state and move', (locale) => {
    const values = { gapPct: -12.34, close: 1234.56, ema20: 1408.35 };
    const slots = Object.fromEntries(
      TEMPLATES.flatMap((s) => slotsOf(s.text)).map((name) => [name, '1.234,56'])
    );
    for (const now of combos) {
      for (const before of [null, ...combos]) {
        const withValues = Object.fromEntries(
          Object.entries(byId(now)).map(([id, s]) => [id, { ...s, values }])
        );
        const text = composeStateDepth(
          { byId: withValues },
          stateTpl,
          locale,
          before ? aWeekBefore(before) : null,
          (_id: string, _locale: string, template: string) =>
            renderTemplate(template, slots, 'depth')
        );
        const context = `${locale} ${before} -> ${now}: "${text}"`;
        expectWellFormed(text, context);
        expect(text, context).not.toMatch(MM2_SCORE_FRAGMENT);
        expect(text.length, context).toBeLessThanOrEqual(VIEWED.depth);
      }
    }
  });

  it('should name no score or points in any Backdrop string (MM-2)', () => {
    const SCORE_WORD =
      /(?<!\p{L})(?:scores?|points?(?! the same way)|notas?|pontos?|pontuaç(?:ão|ões)|puntuaci(?:ón|ones)|puntaje|calificación|puntos?|Wert|Wertung|Punkte?n?|Punktzahl|Punktestand)(?!\p{L})/iu;
    const strings = ALL.filter((s) =>
      /^(?:(?:state-beats|market-backdrop)\.json:|edge-sentences\.json:sentences\.(?:.*\.state|missing\.macro(?:\.some)?)$)/.test(
        s.key
      )
    );
    expect(strings.filter((s) => s.key.includes(':read.'))).toHaveLength(24);
    for (const s of strings) expect(s.text, label(s)).not.toMatch(SCORE_WORD);
    // Control: the scored sentences do name it, in every language.
    const scored = TEMPLATES.filter((s) => s.key === 'signal-sentences.json:MAC-01.ACTIVE');
    for (const s of scored) expect(s.text, label(s)).toMatch(SCORE_WORD);
  });

  it.each(LOCALES)('should read whole in %s for every state and every move', (locale) => {
    for (const now of combos) {
      for (const before of [null, ...combos]) {
        for (const weekly of [true, false]) {
          const points = now.filter((s) => s === 'ACTIVE').length;
          const text = composeStateLead(
            { byId: byId(now), groupTotals: { macro_environment: points }, signalLabels },
            stateTpl,
            locale,
            before ? aWeekBefore(before) : null,
            weekly
          );
          const context = `${locale} ${before} -> ${now} weekly=${weekly}`;
          expectWellFormed(text, context);
          expect(text, context).not.toMatch(MM2_SCORE_FRAGMENT);
          expect(text.length, context).toBeLessThanOrEqual(VIEWED.lead);
          // For an edition without a story, the /market card shows the first sentence alone.
          const card = /^.*?[.!?](?=\s|$)/.exec(text)![0];
          expect(card.length, `${context}: the card is a fragment: "${card}"`).toBeGreaterThan(35);
          expect(card, context).toMatch(/\p{Ll}{2}\.$/u);
          // Money in circulation is a monthly figure: its change is never called this week's.
          const moved = weekly && before !== null && before.some((s, i) => i < 2 && s !== now[i]);
          expect(THIS_WEEK[locale].test(text), `${context}: "${text}"`).toBe(moved);
        }
      }
    }
  });
});
