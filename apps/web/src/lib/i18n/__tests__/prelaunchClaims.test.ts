/**
 * Gate PRELAUNCH-CLAIMS-1 · P36 (`5.1194`, `5.1195`, `5.1077`; founder approval of every text and
 * of D1–D7: DR-2026-12-29-webapp-p35-p36-founder-answers, in the private docs).
 *
 * diBoaS is pre-launch: the site may not state as live that diBoaS deploys funds, uses protocols,
 * monitors positions, moves money instantly, has no lock-ups or penalties, rebalances
 * automatically, guarantees anything, or that "today you can" do a real-money thing.
 *
 * G1 · claim families (shared with llms.txt in `searchTextHonesty.test.ts`) over the product
 *      catalogues, apps/web source literals and the email templates. Educational namespaces
 *      (Learn, stories, payment and gold history, financial crises, Money Tools) and /protocols'
 *      protocol facts are out of scope by name. Out-of-scope claims the founder kept for follow-up
 *      (D3) are pinned by key AND text with their register id: an edited pin fails until re-read.
 * G2 · each approved capability text carries the pre-launch frame or the planned-product opening,
 *      and no "As planned" + present tense.
 * G3 · the fee texts say the plans may change before launch; a penalty-free claim names the fee.
 * G6 · the Help FAQPage JSON-LD resolves its slots exactly as the visible answer does (5.1077).
 * G7 · /security's English fallback equals the approved English description.
 * G8 · FEES.md FE-1a: wherever a catalogue shows the Sell/Exit rate, it shows the floor too.
 * (G4 and G5 live in `retiredStrategies.test.ts` and `protectionClaims.test.ts`.)
 *
 * Every finding of the plan reviews, Simulation 1, the audits and Simulation 2 is a control here.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createIntl, createIntlCache } from 'react-intl';
import { sourceLiterals } from '@diboas/test-support';
import { claimHits } from './prelaunchFamilies';
import { FAQ_TOPICS, resolveAnswerSlots } from '@/config/faqRegistry';
import { buildAllFeeValues } from '@/lib/market-data/feeComparisonValues';
// The fee constants (FEES.md), not the pipeline's monthly series: no weekly-gate read (5.478).
import { FALLBACK_MARKET_DATA } from '@/lib/market-data/constants';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
type Locale = (typeof LOCALES)[number];
const REPO = join(__dirname, '../../../../../..');
const TRANSLATIONS = join(REPO, 'packages/i18n/translations');
const WEB_SRC = join(REPO, 'apps/web/src');
const EMAIL_SRC = join(REPO, 'packages/email/src');

const catalogue = (l: string, ns: string): unknown =>
  JSON.parse(readFileSync(join(TRANSLATIONS, l, `${ns}.json`), 'utf8'));
function at(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((o, k) => (o == null ? o : (o as Record<string, unknown>)[k]), obj);
}
function leaves(o: unknown, p = '', out: Array<[string, string]> = []): Array<[string, string]> {
  if (typeof o === 'string') out.push([p, o]);
  else if (Array.isArray(o)) o.forEach((v, i) => leaves(v, p ? `${p}.${i}` : `${i}`, out));
  else if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) leaves(v, p ? `${p}.${k}` : k, out);
  return out;
}
const sha16 = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
/**
 * Source files a visitor can read. Out by name, with the reason: tests; Storybook stories (never
 * shipped); `app/api/**` (server responses and logs, not page copy).
 */
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules' && !full.endsWith(`app${sep}api`))
        files(full, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
/** Prose, not a token: a literal of three words or more ('instant' as a scroll setting is not copy). */
const isProse = (text: string) => text.trim().split(/\s+/).length >= 3;
/** Source literals that state a family on purpose, pinned by exact text. */
const SOURCE_PINNED: Readonly<Record<string, string>> = {
  // PAGE_SEO_CONFIG.business: /business, out of P36's scope, kept for follow-up (5.1201)
  ae438680e580f5ef: 'apps/web/src/lib/seo/constants.ts · 5.1201',
  // PAGE_SEO_CONFIG learn/payment-history: the Learn story title, educational
  fc3f224936a31c06: 'apps/web/src/lib/seo/constants.ts · educational (Learn)',
};

/** G1 scope: the product namespaces. Everything else is educational or a protocol fact. */
const PRODUCT_NAMESPACES = [
  'security',
  'faq',
  'landing-help',
  'landing-b2c',
  'landing-b2b',
  'about',
  'common',
  'share',
  'waitlist',
] as const;

/** D3 (founder, 2026-12-29): out-of-scope claims kept for follow-up, pinned by key and text. */
const PINNED: Readonly<Record<string, { register: string; sha: string }>> = {
  'en:about:business.pitch': { register: '5.1200', sha: '5d8b6d1cf9d5edc5' },
  'pt-BR:about:business.pitch': { register: '5.1200', sha: 'fd079953d7c4371d' },
  'es:about:business.pitch': { register: '5.1200', sha: '3d50da523a0b92f4' },
  'de:about:business.pitch': { register: '5.1200', sha: '5132f2b94c030f50' },
  'en:landing-b2b:features.cards.payAnyone.imageAlt': {
    register: '5.1201',
    sha: '1183315f8cffd90e',
  },
  'pt-BR:landing-b2b:features.cards.payAnyone.imageAlt': {
    register: '5.1201',
    sha: 'a2abee9aef93ba1e',
  },
  'es:landing-b2b:features.cards.payAnyone.imageAlt': {
    register: '5.1201',
    sha: '63e11659d3255615',
  },
  'de:landing-b2b:features.cards.payAnyone.imageAlt': {
    register: '5.1201',
    sha: 'c62138b4466e034f',
  },
  'de:landing-b2b:startupTreasury.body.2': { register: '5.1201', sha: 'd3b6ba78e8a9ed40' },
};

describe('G1 · no pre-launch claim stated as live (PRELAUNCH-CLAIMS-1)', () => {
  it('should find no claim in the product catalogues outside the pinned follow-ups', () => {
    const found: string[] = [];
    const pinnedSeen = new Set<string>();
    for (const l of LOCALES)
      for (const ns of PRODUCT_NAMESPACES)
        for (const [path, text] of leaves(catalogue(l, ns))) {
          const hits = claimHits(text);
          if (!hits.length) continue;
          const id = `${l}:${ns}:${path}`;
          const pin = PINNED[id];
          if (!pin)
            found.push(`${id} [${hits.map((h) => h.family).join(',')}] ${text.slice(0, 90)}`);
          else {
            pinnedSeen.add(id);
            expect(sha16(text), `${id} changed: read it again (${pin.register})`).toBe(pin.sha);
          }
        }
    expect(found).toEqual([]);
    // A pin that no longer matches a claim hides nothing and must leave the list.
    expect([...pinnedSeen].sort()).toEqual(Object.keys(PINNED).sort());
  });

  it('should find no claim in apps/web or email source literals', () => {
    const found: string[] = [];
    const pinnedSeen = new Set<string>();
    for (const f of [...files(WEB_SRC), ...files(EMAIL_SRC)]) {
      const rel = relative(REPO, f).split(sep).join('/');
      for (const t of sourceLiterals(readFileSync(f, 'utf8'), f)) {
        if (!isProse(t.text) || !claimHits(t.text).length) continue;
        if (SOURCE_PINNED[sha16(t.text)]) pinnedSeen.add(sha16(t.text));
        else found.push(`${rel}:${t.line} ${t.text.slice(0, 80)}`);
      }
    }
    expect(found).toEqual([]);
    expect([...pinnedSeen].sort()).toEqual(Object.keys(SOURCE_PINNED).sort());
    // Parses every source file: allow for a loaded runner (the coverage run, as retiredStrategies).
  }, 30_000);

  it('should catch every sentence P36 removed (positive controls)', () => {
    for (const removed of [
      'How diBoaS protects your money. Your wallet, your keys. Non-custodial architecture. 24/7 monitoring.',
      'We monitor all positions 24/7.',
      'We only use audited, established protocols. Each one is listed on our protocols page with its track record.',
      'Every strategy is built on protocols with a public on-chain history, and positions are monitored 24/7.',
      'Yes. No lock-ups. You set the floor: "always keep $500 liquid." We only deploy what\'s above that.',
      'Today, you can send digital dollars to other diBoaS users where supported.',
      'Sim. Sem bloqueios. Você define o mínimo. Só colocamos pra trabalhar o que estiver acima.',
      'Hoje, você pode enviar dólar digital para outros usuários do diBoaS onde houver suporte.',
      'Como o diBoaS protege seu dinheiro. Monitoramento 24/7.',
      'Usamos apenas protocolos auditados e estabelecidos.',
      'Sí. Sin bloqueos. Solo ponemos a trabajar lo que está por encima.',
      'Hoy, puedes enviar dólares digitales a otros usuarios de diBoaS donde esté soportado.',
      'Solo usamos protocolos auditados y establecidos.',
      'Ja. Keine Sperrfristen. Wir setzen nur ein, was darüber liegt.',
      'Heute kannst du digitale Dollar an andere diBoaS-Nutzer senden, wo unterstützt.',
      'Wie diBoaS dein Geld mit nicht-verwahrender Architektur und 24/7-Überwachung schützt.',
      'Wir nutzen nur geprüfte, etablierte Protokolle.',
      'No monthly fee. You stay in control. Pull out anytime. Same-day liquidity.',
      'diBoaS for Business hilft Unternehmen, mit taggleicher Liquidität.',
      'No fees, monitored 24/7.',
      // Build finding: a compound with "nicht-" is not a negation.
      'Eine nicht-verwahrende Architektur mit 24/7-Überwachung.',
    ])
      expect(claimHits(removed).length, removed).toBeGreaterThan(0);
  });

  it('should pass the approved negations and risk statements (negative controls)', () => {
    for (const safe of [
      "We don't promise guaranteed returns because nobody can.",
      'A gente não promete retorno garantido porque ninguém pode.',
      'Não existe retorno garantido.',
      'No automáticamente. No sin riesgo. Con reglas.',
      'Keine garantierte Rendite.',
      'diBoaS would never move your money without your approval.',
      'Nothing is placed in any protocol today.',
    ])
      expect(claimHits(safe), safe).toEqual([]);
  });
});

/** The keys of Appendix A that describe a capability: each carries the frame. */
const FRAMED_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['security', 'seo.description'],
  ['security', 'seo.ogDescription'],
  ['security', 'hero.subtitle'],
  ['security', 'sections.wallet.paragraphs.0'],
  ['faq', 'items.vsBankSavings.answer'],
  ['faq', 'items.rebalancing.answer'],
  ['faq', 'items.canSwitchStrategies.answer'],
  ['faq', 'items.liquidity.answer'],
  ['faq', 'items.whyCantTouch.answer'],
  ['faq', 'items.catch.answer'],
  ['faq', 'items.whereMoneyGoes.answer'],
  ['faq', 'items.pixFaq.answer'],
  ['faq', 'items.sendMoney.answer'],
  ['faq', 'items.justTransfers.answer'],
  ['faq', 'items.howPossible.answer'],
  ['faq', 'items.whatIsBalance.answer'],
  ['faq', 'items.payments.answer'],
  ['landing-b2c', 'catch.feeParagraph'],
];
const FRAME: Record<Locale, RegExp> = {
  en: /pre-launch|planned real-money product|no real-money features|not yet live/i,
  'pt-BR': /pré-lançamento|produto planejado com dinheiro de verdade|dinheiro de verdade no ar/i,
  es: /pre-lanzamiento|producto previsto con dinero real|dinero real disponible/i,
  de: /vor dem Start|geplanten Produkt mit echtem Geld|mit echtem Geld gibt es noch nicht/i,
};
/** "As planned" followed by the present tense reads as live (plan review finding). */
const AS_PLANNED_PRESENT: Record<Locale, RegExp> = {
  en: /\bas planned(?: today)?,\s+[^.]{0,30}?\b(?:is|are|has|have|can|does|uses|charges|keeps|moves)\b/i,
  'pt-BR': /\bcomo planejado(?: hoje)?,\s+[^.]{0,30}?\b(?:é|são|tem|pode|usa|cobra)\b/i,
  es: /\bcomo está previsto(?: hoy)?,\s+[^.]{0,30}?\b(?:es|son|tiene|puede|usa|cobra)\b/i,
  de: /\bwie (?:heute )?geplant,\s+[^.]{0,30}?\b(?:ist|sind|hat|kann|nutzt|berechnet)\b/i,
};

describe('G2 · the approved capability texts carry the pre-launch frame', () => {
  it.each(LOCALES)(
    'should frame every capability text in %s, never "as planned" + present',
    (l) => {
      for (const [ns, key] of FRAMED_KEYS) {
        const text = at(catalogue(l, ns), key);
        expect(text, `${l}:${ns}:${key} missing`).toEqual(expect.any(String));
        expect(text as string, `${l}:${ns}:${key}`).toMatch(FRAME[l]);
        expect(text as string, `${l}:${ns}:${key}`).not.toMatch(AS_PLANNED_PRESENT[l]);
      }
    }
  );

  it('should catch "as planned" + present in each language (positive controls)', () => {
    expect('As planned, diBoaS uses lending protocols.').toMatch(AS_PLANNED_PRESENT.en);
    expect('Como planejado, o diBoaS usa protocolos.').toMatch(AS_PLANNED_PRESENT['pt-BR']);
    expect('Como está previsto, diBoaS usa protocolos.').toMatch(AS_PLANNED_PRESENT.es);
    expect('Wie geplant, diBoaS nutzt Protokolle.').toMatch(AS_PLANNED_PRESENT.de);
    expect('As planned today, there would be no monthly account fee.').not.toMatch(
      AS_PLANNED_PRESENT.en
    );
  });
});

const MAY_CHANGE: Record<Locale, RegExp> = {
  en: /may change before launch/,
  'pt-BR': /podem mudar antes do lançamento/,
  es: /pueden cambiar antes del lanzamiento/,
  de: /bis zum Start noch ändern/,
};
const FOR_LAUNCH =
  /for when [^.]{0,40}launch|para quando [^.]{0,40}lançamento|para cuando [^.]{0,40}lanzamiento|für den Start geplant/i;
const PENALTY_FREE: Record<Locale, RegExp> = {
  en: /\bno (?:other )?penalt/i,
  'pt-BR': /\bnenhuma (?:outra )?multa|\bsem multa/i,
  es: /\bninguna (?:otra )?penalizaci|\bsin penalizaci/i,
  de: /\bkeine (?:weitere )?Strafgebühr|\bohne Strafe/i,
};
const EXIT_FEE: Record<Locale, RegExp> = {
  en: /exit fee/i,
  'pt-BR': /taxa de saída/i,
  es: /comisión de salida/i,
  de: /Ausstiegsgebühr/i,
};

describe('G3 · fee texts are plans that may change, and never penalty-free without the fee', () => {
  it.each(LOCALES)('should keep both fee texts in %s as plans that may change', (l) => {
    for (const [ns, key] of [
      ['landing-b2c', 'catch.feeParagraph'],
      ['faq', 'items.catch.answer'],
    ] as const) {
      const text = at(catalogue(l, ns), key) as string;
      expect(text, `${l}:${ns}:${key}`).toMatch(MAY_CHANGE[l]);
      expect(text, `${l}:${ns}:${key}`).not.toMatch(FOR_LAUNCH);
    }
  });

  it.each(LOCALES)('should name the exit fee wherever %s says "no penalty"', (l) => {
    for (const key of ['items.canSwitchStrategies.answer', 'items.liquidity.answer']) {
      const text = at(catalogue(l, 'faq'), key) as string;
      if (PENALTY_FREE[l].test(text)) expect(text, `${l}:faq:${key}`).toMatch(EXIT_FEE[l]);
    }
  });

  it('should catch the review findings (positive controls)', () => {
    expect('The fees planned for when we launch.').toMatch(FOR_LAUNCH);
    expect(PENALTY_FREE.en.test('You can switch at any time, no penalty.')).toBe(true);
    expect('You can switch at any time, no penalty.').not.toMatch(EXIT_FEE.en);
  });
});

describe('G6 · the Help FAQPage JSON-LD states what the page states (5.1077)', () => {
  const fees = FALLBACK_MARKET_DATA.platformFees;
  it.each(LOCALES)('should resolve every Help answer in %s exactly as react-intl does', (l) => {
    const values = buildAllFeeValues(fees, l);
    const faq = catalogue(l, 'faq');
    for (const id of Object.values(FAQ_TOPICS).flat()) {
      const key = `faq.items.${id}.answer`;
      const answer = at(faq, `items.${id}.answer`);
      if (typeof answer !== 'string') continue;
      const jsonLd = resolveAnswerSlots(answer, values.get(key));
      expect(jsonLd, key).not.toMatch(/\{[^}]*\}/);
      const intl = createIntl({ locale: l, messages: { [key]: answer } }, createIntlCache());
      const visible = intl.formatMessage({ id: key }, values.get(key));
      expect(jsonLd, `${l} ${key}`).toBe(visible);
    }
  });

  it('should refuse a slot with no value or a non-simple argument', () => {
    expect(() => resolveAnswerSlots('Pay {sellRate}.', {})).toThrow(/no value/);
    expect(() => resolveAnswerSlots('Pay {sellRate}.', undefined)).toThrow(/no value/);
    expect(() => resolveAnswerSlots('{n, plural, one {# day} other {# days}}', { n: 1 })).toThrow(
      /not a simple argument/
    );
    expect(resolveAnswerSlots('No slots here.', undefined)).toBe('No slots here.');
  });

  it('should build the Help page JSON-LD through resolveAnswerSlots', () => {
    const page = readFileSync(join(WEB_SRC, 'app/[locale]/(landing)/help/page.tsx'), 'utf8');
    expect(page).toMatch(
      /resolveAnswerSlots\(answer, feeValues\.get\(`faq\.items\.\$\{id\}\.answer`\)\)/
    );
    expect(page).toMatch(
      /buildAllFeeValues\(marketDataService\.getSync\(\)\.platformFees, locale\)/
    );
  });
});

describe('G7 · /security never falls back to "24/7 monitoring"', () => {
  it('should use the approved English description as the fallback', () => {
    const page = readFileSync(join(WEB_SRC, 'app/[locale]/(landing)/security/page.tsx'), 'utf8');
    const approved = at(catalogue('en', 'security'), 'seo.description') as string;
    const fallback = sourceLiterals(page, 'page.tsx').map((t) => t.text);
    expect(fallback).toContain(approved);
    expect(page).not.toMatch(/24\/7/);
  });
});

/** Texts that show the Sell/Exit rate; each must show the floor (FEES.md FE-1a). */
const SHOWS_RATE = /\{sellRate\}|\{exitRate\}|0[.,]39\s?%/;
const SHOWS_FLOOR = /\{sellMin\}|\{min\}|0[.,]25/;
/** Out of scope, kept for follow-up (founder D2/D3/D6), pinned by key and text. */
const FLOOR_PINNED: Readonly<Record<string, { register: string; sha: string }>> = {
  'en:landing-b2b:fees.rows.sell.difference': { register: '5.1201', sha: 'b9431d6e67fb4bd3' },
  'en:landing-b2b:fees.rows.sell.example': { register: '5.1201', sha: '4034e9d375018063' },
  'en:landing-b2c:fees.rows.strategies.diboas': { register: '5.1204', sha: '51244859b509d7e1' },
  'pt-BR:landing-b2b:fees.rows.sell.difference': { register: '5.1201', sha: 'cf6db3e0e1a5ecc1' },
  'pt-BR:landing-b2b:fees.rows.sell.example': { register: '5.1201', sha: '44dff7f888c4d8b1' },
  'pt-BR:landing-b2c:fees.rows.strategies.diboas': { register: '5.1204', sha: '9932d5c5f56f0275' },
  'es:landing-b2b:fees.rows.sell.difference': { register: '5.1201', sha: 'b0f589dbe5ea7eff' },
  'es:landing-b2b:fees.rows.sell.example': { register: '5.1201', sha: 'fdd5c8218f33a372' },
  'es:landing-b2c:fees.rows.strategies.diboas': { register: '5.1204', sha: '511bc242749f72d1' },
  'de:landing-b2b:fees.rows.sell.difference': { register: '5.1201', sha: '7f3a125a75ad7f66' },
  'de:landing-b2b:fees.rows.sell.example': { register: '5.1201', sha: '07953662c99497b5' },
  'de:landing-b2c:fees.rows.strategies.diboas': { register: '5.1204', sha: '73fd7ebb147946e2' },
};

describe('G8 · the exit-fee floor appears next to the rate (FEES.md FE-1a, founder D6)', () => {
  it('should show the floor wherever a catalogue shows the Sell/Exit rate, outside the pins', () => {
    const found: string[] = [];
    const seen = new Set<string>();
    for (const l of LOCALES)
      for (const f of readdirSync(join(TRANSLATIONS, l)).filter((n) => n.endsWith('.json')))
        for (const [path, text] of leaves(catalogue(l, f.replace(/\.json$/, '')))) {
          if (!SHOWS_RATE.test(text) || SHOWS_FLOOR.test(text)) continue;
          const id = `${l}:${f.replace(/\.json$/, '')}:${path}`;
          const pin = FLOOR_PINNED[id];
          if (!pin) found.push(`${id} — ${text.slice(0, 80)}`);
          else {
            seen.add(id);
            expect(sha16(text), `${id} changed: read it again (${pin.register})`).toBe(pin.sha);
          }
        }
    expect(found).toEqual([]);
    expect([...seen].sort()).toEqual(Object.keys(FLOOR_PINNED).sort());
  });

  it.each(LOCALES)('should render the floor beside the rate in the %s fee texts', (l) => {
    const values = buildAllFeeValues(FALLBACK_MARKET_DATA.platformFees, l);
    for (const [ns, key] of [
      ['landing-b2c', 'catch.feeParagraph'],
      ['faq', 'items.catch.answer'],
    ] as const) {
      const id = `${ns}.${key}`;
      const messages = { [id]: at(catalogue(l, ns), key) as string };
      const intl = createIntl({ locale: l, messages }, createIntlCache());
      const rendered = intl.formatMessage({ id }, values.get(id));
      // The rate, then the floor within the same sentence.
      expect(rendered, `${l} ${id}`).toMatch(/0[.,]39\s?%[^.]{0,60}0[.,]25/);
    }
  });

  it('should flag the floor missing beside a rate (positive control)', () => {
    expect(SHOWS_RATE.test('diBoaS would charge {sellRate} of the amount sold.')).toBe(true);
    expect(SHOWS_FLOOR.test('diBoaS would charge {sellRate} of the amount sold.')).toBe(false);
  });
});
