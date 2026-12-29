/**
 * Gate PRELAUNCH-CLAIMS-1 · P36 (`5.1194`, `5.1195`, `5.1077`; founder approval of every text and
 * of D1–D7: DR-2026-12-29-webapp-p35-p36-founder-answers, in the private docs).
 *
 * diBoaS is pre-launch: the site may not state as live that diBoaS deploys funds, uses protocols,
 * monitors positions, moves money instantly, has no lock-ups or penalties, rebalances
 * automatically, guarantees anything, or that "today you can" do a real-money thing.
 *
 * G1 · claim families (`prelaunchFamilies.ts`, shared with llms.txt in `searchTextHonesty`) over
 *      the product catalogues (every namespace classified, none unscanned by accident), and the
 *      string literals AND JSX text of apps/web and the email templates.
 * G2 · every approved text is pinned by key and text (`prelaunchPins.json`): an edit fails until
 *      it is read again; capability texts carry the pre-launch frame, never "As planned" + present.
 * G3 · the fee texts say the plans may change before launch; leaving a strategy names the fee.
 * G6 · the Help FAQPage JSON-LD resolves its slots exactly as the visible answer does (5.1077).
 * G7 · /security's English fallback equals the approved English description.
 * G8 · FEES.md FE-1a: every text that shows the Sell/Exit rate shows the floor too.
 * Follow-ups the founder kept (D3: `5.1200`–`5.1206`) are pinned by key or file and text, whether
 * or not a family fires, so none can change unread. (G4, G5: retiredStrategies, protectionClaims.)
 *
 * Every finding of the plan reviews, Simulation 1, the audits and Simulation 2 is a control here.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createIntl, createIntlCache } from 'react-intl';
import { jsxTexts, sourceLiterals } from '@diboas/test-support';
import { claimHits, type ClaimLocale } from './prelaunchFamilies';
import pins from './prelaunchPins.json';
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
const FEES = FALLBACK_MARKET_DATA.platformFees;

const APPROVED = pins.approved as Record<string, string>;
const FOLLOW_UPS = pins.followUps as Record<string, { register: string; sha: string }>;
const SOURCE_FOLLOW_UPS = pins.sourceFollowUps as Record<string, string>;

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
/** Every namespace of a locale, the `legal/` folder included ("legal/terms"). */
function namespaces(l: string, dir = join(TRANSLATIONS, l), prefix = ''): string[] {
  return readdirSync(dir).flatMap((n) =>
    statSync(join(dir, n)).isDirectory()
      ? namespaces(l, join(dir, n), `${prefix}${n}/`)
      : n.endsWith('.json')
        ? [`${prefix}${n.replace(/\.json$/, '')}`]
        : []
  );
}

/**
 * Source files a visitor can read. Out by name, with the reason: tests; Storybook stories (never
 * shipped); `app/api/**` except the share-image texts (`app/api/og`), being server responses.
 */
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules') continue;
      if (full.endsWith(`app${sep}api`)) files(join(full, 'og'), out);
      else files(full, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
/** An identifier, not copy: one lower-case token such as a scroll `behavior: 'instant'`. */
const isToken = (text: string) => /^[a-z][a-z0-9-]*$/.test(text.trim());

/** G1 scope: what a visitor reads as the product. */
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
/**
 * Out of G1 by name, with the reason. Educational: the history of money and payments, Learn,
 * stories and Money Tools (owned by the Learn lane; their diBoaS comparisons are follow-up
 * `5.1203`, pinned). Protocol facts: /protocols ("can withdraw anytime" describes a protocol).
 * Market: /market's own guards. Legal: Legal-owned and Legal-reviewed text. Site chrome: SEO
 * and email-preference screens checked by their own gates.
 */
const OUT_OF_SCOPE =
  /^(?:learn|learn-.+|stories|story-timeline|gold-history|payment-history|financial-crises|btc-history-.+|tools|tools-.+|protocols|market|market-.+|legal\/.+|legal|email-preferences|delete-confirm|errors|seo|navigation|cookies?|not-found)$/;

describe('G1 · no pre-launch claim stated as live (PRELAUNCH-CLAIMS-1)', () => {
  it('should classify every namespace as product or out of scope by name', () => {
    for (const l of LOCALES)
      for (const ns of namespaces(l))
        expect(
          (PRODUCT_NAMESPACES as readonly string[]).includes(ns) || OUT_OF_SCOPE.test(ns),
          `${l}:${ns} is neither a product namespace nor out of scope by name`
        ).toBe(true);
  });

  it('should find no claim in the product catalogues outside the pinned follow-ups', () => {
    const found: string[] = [];
    for (const l of LOCALES)
      for (const ns of PRODUCT_NAMESPACES)
        for (const [path, text] of leaves(catalogue(l, ns))) {
          const hits = claimHits(text, l as ClaimLocale);
          const id = `${l}:${ns}:${path}`;
          if (hits.length && !FOLLOW_UPS[id])
            found.push(`${id} [${hits.map((h) => h.family).join(',')}] ${text.slice(0, 90)}`);
        }
    expect(found).toEqual([]);
  });

  it('should keep every follow-up text pinned: an edit fails until it is read again', () => {
    for (const [id, pin] of Object.entries(FOLLOW_UPS)) {
      const [l, ns, path] = id.split(':') as [string, string, string];
      const text = at(catalogue(l, ns), path);
      expect(text, `${id} (${pin.register}) is gone: take it off the list`).toEqual(
        expect.any(String)
      );
      expect(sha16(text as string), `${id} changed: read it again (${pin.register})`).toBe(pin.sha);
    }
  });

  it('should find no claim in apps/web or email source text, literals and JSX alike', () => {
    const found: string[] = [];
    const seen = new Set<string>();
    for (const f of [...files(WEB_SRC), ...files(EMAIL_SRC)]) {
      const rel = relative(REPO, f).split(sep).join('/');
      const src = readFileSync(f, 'utf8');
      for (const t of [...sourceLiterals(src, f), ...jsxTexts(src, f)]) {
        if (isToken(t.text)) continue;
        const pinId = `${rel}#${sha16(t.text)}`;
        if (SOURCE_FOLLOW_UPS[pinId]) seen.add(pinId);
        else if (claimHits(t.text).length) found.push(`${rel}:${t.line} ${t.text.slice(0, 80)}`);
      }
    }
    expect(found).toEqual([]);
    // Each pin is found in its own file (a pinned sentence copied elsewhere is not excused).
    expect([...seen].sort()).toEqual(Object.keys(SOURCE_FOLLOW_UPS).sort());
  }, 30_000);

  it('should read JSX text, not only string literals (audit finding)', () => {
    const jsx = 'export const A = () => <p>Withdraw <strong>instantly</strong>, any time.</p>;';
    const texts = jsxTexts(jsx, 'a.tsx').map((t) => t.text);
    expect(texts.some((t) => claimHits(t).length > 0)).toBe(true);
  });

  it('should catch every sentence P36 removed and every audit bypass (positive controls)', () => {
    const claims: Array<[string, ClaimLocale]> = [
      ['How diBoaS protects your money. Non-custodial architecture. 24/7 monitoring.', 'en'],
      ['We monitor all positions 24/7.', 'en'],
      ['We only use audited, established protocols.', 'en'],
      ['Every strategy is built on protocols, and positions are monitored 24/7.', 'en'],
      ['Yes. No lock-ups. We only deploy what is above that.', 'en'],
      ['Today, you can send digital dollars to other diBoaS users.', 'en'],
      ['Sim. Sem bloqueios. Só colocamos pra trabalhar o que estiver acima.', 'pt-BR'],
      ['Hoje, você pode enviar dólar digital para outros usuários.', 'pt-BR'],
      ['Como o diBoaS protege seu dinheiro. Monitoramento 24/7.', 'pt-BR'],
      ['Usamos apenas protocolos auditados e estabelecidos.', 'pt-BR'],
      ['Sí. Sin bloqueos. Solo ponemos a trabajar lo que está por encima.', 'es'],
      ['Hoy, puedes enviar dólares digitales a otros usuarios.', 'es'],
      ['Solo usamos protocolos auditados y establecidos.', 'es'],
      ['Ja. Keine Sperrfristen. Wir setzen nur ein, was darüber liegt.', 'de'],
      ['Heute kannst du digitale Dollar an andere diBoaS-Nutzer senden.', 'de'],
      ['Wie diBoaS dein Geld mit 24/7-Überwachung schützt.', 'de'],
      ['Wir nutzen nur geprüfte, etablierte Protokolle.', 'de'],
      ['diBoaS for Business hilft Unternehmen, mit taggleicher Liquidität.', 'de'],
      ['Eine nicht-verwahrende Architektur mit 24/7-Überwachung.', 'de'],
      // Implementation audit: negation abuse.
      ['No fees, monitored 24/7.', 'en'],
      ['No waiting — instant withdrawals.', 'en'],
      ['No fees and same-day liquidity.', 'en'],
      ['- No monthly fees\n- Instant withdrawals', 'en'],
      ['Not only cheap but instant.', 'en'],
      ['Never wait again for instant transfers.', 'en'],
      ['No one else monitors positions 24/7 like we do.', 'en'],
      ['Nicht nur günstig und sofort verfügbar.', 'de'],
      ['Nunca foi tão fácil sacar na hora.', 'pt-BR'],
      // Implementation audit: Portuguese "no" is "in the".
      ['Colocamos seu dinheiro no protocolo e monitoramos 24 horas por dia.', 'pt-BR'],
      ['Seu dinheiro no diBoaS é monitorado 24 horas por dia.', 'pt-BR'],
      ['Saque no app na hora.', 'pt-BR'],
      // Implementation audit: inflections, synonyms, spacing, look-alikes.
      ['Same day withdrawals', 'en'],
      ['Risk free returns', 'en'],
      ['No-lockup savings', 'en'],
      ['24x7 monitoring', 'en'],
      ['Positions are watched 24 / 7', 'en'],
      ['Rund-um-die-Uhr-Überwachung', 'de'],
      ['Keine Sperrfrist', 'de'],
      ['Rendimento garantido', 'pt-BR'],
      ['Garantimos seu retorno', 'pt-BR'],
      ['Seu dinheiro está seguro', 'pt-BR'],
      ['Your money is always safe', 'en'],
      ['Garantierter Ertrag', 'de'],
      ['Dein Geld ist sicher', 'de'],
      ['Utilizamos apenas protocolos auditados', 'pt-BR'],
      ['Wir nutzen geprüfte Protokolle', 'de'],
      ['We rebalance your portfolio automatically', 'en'],
      ['Rebalanceamos tu cartera automáticamente', 'es'],
      ['Today you can save in digital dollars', 'en'],
      ['Hoje você já pode investir', 'pt-BR'],
      ['Withdraw within minutes', 'en'],
      ['Sem carência', 'pt-BR'],
      ['Retiros al momento', 'es'],
      ['Put your money to work', 'en'],
      ['around\u00a0the clock', 'en'],
      ['Same\u2011day liquidity', 'en'],
      ['inst\u00adant transfers', 'en'],
      ['instanta\u0302neo', 'pt-BR'],
      ['_instant_ transfers', 'en'],
      ['No diBoaS penalty when you leave.', 'en'],
    ];
    for (const [text, l] of claims)
      expect(claimHits(text, l).length, `${l}: ${text}`).toBeGreaterThan(0);
  });

  it('should pass the approved negations and everyday wording (negative controls)', () => {
    const safe: Array<[string, ClaimLocale]> = [
      ["We don't promise guaranteed returns because nobody can.", 'en'],
      ['A gente não promete retorno garantido porque ninguém pode.', 'pt-BR'],
      ['Não existe retorno garantido.', 'pt-BR'],
      ['No automáticamente. No sin riesgo. Con reglas.', 'es'],
      ['Keine garantierte Rendite.', 'de'],
      ['Risk-free returns do not exist.', 'en'],
      ['Garantierte Renditen gibt es nicht.', 'de'],
      ['diBoaS would never move your money without your approval.', 'en'],
      ['Nothing is placed in any protocol today.', 'en'],
      ['In the planned real-money product, diBoaS would not add any lock-up of its own.', 'en'],
      ['Ein Tipp: Lies zuerst die Kosten.', 'de'],
      ['Wir setzen Cookies nur ein, wenn du zustimmst.', 'de'],
      ['diBoaS is pre-launch: today you can only practice, with practice credits.', 'en'],
      ['Hoje você já pode experimentar no Modo Prática.', 'pt-BR'],
      ['Hoy ya puedes probarlo en el Modo Práctica.', 'es'],
      ['Heute kannst du nur mit Übungscredits üben.', 'de'],
      ['Banks put your money to work and keep most of the upside.', 'en'],
      ['Beim Verlassen fiele die geplante Ausstiegsgebühr an, sonst keine Strafe.', 'de'],
    ];
    for (const [text, l] of safe) expect(claimHits(text, l), `${l}: ${text}`).toEqual([]);
  });
});

/** The approved capability texts that must carry the frame in their locale. */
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
  en: /pre-launch|planned real-money product|no real-money features/i,
  'pt-BR': /pré-lançamento|produto planejado com dinheiro de verdade|dinheiro de verdade no ar/i,
  es: /pre-lanzamiento|producto previsto con dinero real|con dinero real disponible/i,
  de: /vor dem Start|geplanten Produkt mit echtem Geld|ohne Funktionen mit echtem Geld|mit echtem Geld gibt es noch nicht/i,
};
/** "As planned" + the present tense reads as live (plan review finding; widened by the audit). */
const AS_PLANNED_PRESENT: Record<Locale, RegExp> = {
  en: /\bas (?:currently )?planned(?: today)?[,:]\s+[^.]{0,30}?\b(?:is|are|has|have|can|does|uses|charges|keeps|moves|deploys|invests|earns)\b/i,
  'pt-BR':
    /\bcomo (?:está )?planejado(?: hoje)?[,:]\s+[^.]{0,30}?\b(?:é|são|tem|pode|usa|cobra|aplica|investe)\b/i,
  es: /\bcomo (?:está )?previsto(?: hoy)?[,:]\s+[^.]{0,30}?\b(?:es|son|tiene|puede|usa|cobra|invierte)\b/i,
  de: /\bwie (?:heute )?geplant[,:]\s+[^.]{0,30}?\b(?:ist|sind|hat|kann|nutzt|berechnet|investiert)\b/i,
};

describe('G2 · every approved text is pinned, and capability texts carry the frame', () => {
  it('should keep every approved text exactly as approved and native-reviewed', () => {
    for (const [id, sha] of Object.entries(APPROVED)) {
      const [l, ns, path] = id.split(':') as [string, string, string];
      const text = at(catalogue(l, ns), path);
      expect(text, `${id} missing`).toEqual(expect.any(String));
      expect(sha16(text as string), `${id} changed: read it again`).toBe(sha);
    }
    expect(Object.keys(APPROVED).length).toBe(124);
  });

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
    expect('As planned, diBoaS deploys your savings.').toMatch(AS_PLANNED_PRESENT.en);
    expect('As currently planned: diBoaS invests for you.').toMatch(AS_PLANNED_PRESENT.en);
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
/** Planned fees never read as confirmed launch pricing (D6). */
const FOR_LAUNCH =
  /for when [^.]{0,40}launch|at launch|launch pric|are final|para quando [^.]{0,40}lançamento|no lançamento|preços? de lançamento|para cuando [^.]{0,40}lanzamiento|en el lanzamiento|precios? de lanzamiento|zum Start geplant|ab dem Start|Startpreis/i;
const EXIT_FEE: Record<Locale, RegExp> = {
  en: /exit fee/i,
  'pt-BR': /taxa de saída/i,
  es: /comisión de salida/i,
  de: /Ausstiegsgebühr/i,
};
const PENALTY_FREE: Record<Locale, RegExp> = {
  en: /\bno (?:other |early[- ]exit |diboas )?penalt|penalty[- ]free|without (?:a |any )?penalt|free of penalt/i,
  'pt-BR': /\bnenhuma (?:outra )?multa|\bsem multa/i,
  es: /\bninguna (?:otra )?penalizaci|\bsin penalizaci/i,
  de: /\bkeine (?:weitere )?Straf|\bsonst keine Strafe|\bohne Strafe/i,
};

/** Founder 2026-12-29 (night): planned fees are explicitly not confirmed launch pricing. */
const NOT_LAUNCH: Record<Locale, string> = {
  en: 'These are planned fees, not confirmed launch prices.',
  'pt-BR': 'São taxas planejadas, não preços de lançamento confirmados.',
  es: 'Son comisiones previstas, no precios de lanzamiento confirmados.',
  de: 'Das sind geplante Gebühren, keine bestätigten Startpreise.',
};
/** Founder 2026-12-29 (night): a bank savings rate is not described as fixed. */
const FIXED_RATE = /fixed rate|taxa fixa|tipo fijo|festen? Zins/i;
/** Founder 2026-12-29 (night): asking to switch is not the switch being complete. */
const SWITCH_REQUEST: Record<Locale, RegExp> = {
  en: /ask to switch at any time[\s\S]*Completing the switch could take longer/,
  'pt-BR': /pedir a troca a qualquer momento[\s\S]*Concluir a troca poderia levar mais tempo/,
  es: /solicitar el cambio en cualquier momento[\s\S]*Completarlo podría tardar más/,
  de: /jederzeit einen Wechsel beantragen[\s\S]*Bis der Wechsel abgeschlossen ist, könnte es länger dauern/,
};

describe('G3 · fee texts are plans that may change; leaving a strategy names the fee', () => {
  it.each(LOCALES)('should keep both fee texts in %s as plans that may change', (l) => {
    for (const [ns, key] of [
      ['landing-b2c', 'catch.feeParagraph'],
      ['faq', 'items.catch.answer'],
    ] as const) {
      const text = at(catalogue(l, ns), key) as string;
      expect(text, `${l}:${ns}:${key}`).toMatch(MAY_CHANGE[l]);
      // The distinction is explicit, and nothing else in the text reads as launch pricing.
      expect(text, `${l}:${ns}:${key}`).toContain(NOT_LAUNCH[l]);
      expect(text.replace(NOT_LAUNCH[l], ''), `${l}:${ns}:${key}`).not.toMatch(FOR_LAUNCH);
    }
  });

  it.each(LOCALES)('should not call a bank savings rate fixed in %s', (l) => {
    expect(at(catalogue(l, 'faq'), 'items.vsBankSavings.answer') as string).not.toMatch(FIXED_RATE);
  });

  it.each(LOCALES)('should tell asking to switch from the switch being complete in %s', (l) => {
    expect(at(catalogue(l, 'faq'), 'items.canSwitchStrategies.answer') as string).toMatch(
      SWITCH_REQUEST[l]
    );
  });

  it('should catch the founder\'s corrections when reverted (positive controls)', () => {
    expect('Your money earns a fixed rate.').toMatch(FIXED_RATE);
    expect('Seu dinheiro rende uma taxa fixa.').toMatch(FIXED_RATE);
    expect('Dein Geld verdient einen festen Zinssatz.').toMatch(FIXED_RATE);
    expect('you could switch at any time.').not.toMatch(SWITCH_REQUEST.en);
    expect('Our launch prices are below.').toMatch(FOR_LAUNCH);
  });

  it.each(LOCALES)('should name the exit fee when leaving a strategy in %s', (l) => {
    const cs = at(catalogue(l, 'faq'), 'items.canSwitchStrategies.answer') as string;
    expect(cs).toMatch(EXIT_FEE[l]);
    const lq = at(catalogue(l, 'faq'), 'items.liquidity.answer') as string;
    if (PENALTY_FREE[l].test(lq)) expect(lq).toMatch(EXIT_FEE[l]);
  });

  it('should catch the review findings (positive controls)', () => {
    expect('The fees planned for when we launch.').toMatch(FOR_LAUNCH);
    expect('Only the design may change before launch; the fees are final.').toMatch(FOR_LAUNCH);
    expect('Our launch pricing is below.').toMatch(FOR_LAUNCH);
    for (const t of [
      'You can switch, no penalty.',
      'no diBoaS penalty',
      'penalty-free',
      'without penalty',
    ])
      expect(PENALTY_FREE.en.test(t), t).toBe(true);
  });
});

describe('G6 · the Help FAQPage JSON-LD states what the page states (5.1077)', () => {
  it.each(LOCALES)('should resolve every Help answer in %s exactly as react-intl does', (l) => {
    const values = buildAllFeeValues(FEES, l);
    const faq = catalogue(l, 'faq');
    for (const id of Object.values(FAQ_TOPICS).flat()) {
      const key = `faq.items.${id}.answer`;
      const answer = at(faq, `items.${id}.answer`);
      expect(answer, `${l} ${key} missing`).toEqual(expect.any(String));
      const jsonLd = resolveAnswerSlots(answer as string, values.get(key));
      expect(jsonLd, key).not.toMatch(/\{[^}]*\}/);
      const messages = { [key]: answer as string };
      const intl = createIntl({ locale: l, messages }, createIntlCache());
      expect(jsonLd, `${l} ${key}`).toBe(intl.formatMessage({ id: key }, values.get(key)));
    }
  });

  it('should refuse a slot with no value or a non-simple argument', () => {
    expect(() => resolveAnswerSlots('Pay {sellRate}.', {})).toThrow(/no value/);
    expect(() => resolveAnswerSlots('Pay {sellRate}.', undefined)).toThrow(/no value/);
    expect(() => resolveAnswerSlots('{n, plural, one {# day} other {# days}}', { n: '1' })).toThrow(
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
    // R-10 (audit finding): a slot error drops that entry and is logged; the page never fails.
    expect(page).toMatch(/try \{\s*resolved = answer && resolveAnswerSlots\(/);
    expect(page).toMatch(/catch \(error\) \{[\s\S]{0,200}Logger\.error\(/);
  });
});

describe('G7 · /security never falls back to "24/7 monitoring"', () => {
  it('should use the approved English description as the fallback', () => {
    const page = readFileSync(join(WEB_SRC, 'app/[locale]/(landing)/security/page.tsx'), 'utf8');
    const approved = at(catalogue('en', 'security'), 'seo.description') as string;
    expect(sourceLiterals(page, 'page.tsx').map((t) => t.text)).toContain(approved);
    expect(page).not.toMatch(/24\/7/);
  });
});

/** A literal Sell/Exit rate in words or digits; the floor only as a currency figure or a slot. */
const LITERAL_RATE = /0[.,]39\s?(?:%|percent|por cento|por ciento|Prozent)/i;
const SHOWS_FLOOR = /\{sellMin\}|\{min\}|(?:US\$|R\$|\$)\s?0[.,]25\b|\b0[.,]25\s?€/;
/** Follow-ups (founder D2/D3/D6) where the rate stands without its floor today. */
const FLOOR_PINNED: ReadonlySet<string> = new Set([
  'landing-b2b:fees.rows.sell.difference',
  'landing-b2b:fees.rows.sell.example',
  'landing-b2c:fees.rows.strategies.diboas',
]);
/** The catalogue keys fed the Sell or Strategy-Exit rate, read from the fee builder itself. */
function rateKeys(l: Locale): string[] {
  const values = buildAllFeeValues(FEES, l);
  const sell = values.get('landing-b2c.fees.rows.selling.diboas')!.rate;
  const exit = values.get('landing-b2c.fees.rows.strategies.diboas')!.exitRate;
  return [...values]
    .filter(([, v]) => Object.values(v).some((x) => x === sell || x === exit))
    .map(([k]) => k);
}

describe('G8 · the exit-fee floor appears next to the rate (FEES.md FE-1a, founder D6)', () => {
  it.each(LOCALES)('should show the floor in every %s text fed the Sell or Exit rate', (l) => {
    const keys = rateKeys(l);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    for (const key of keys) {
      const [ns, ...rest] = key.split('.');
      const id = `${ns}:${rest.join('.')}`;
      if (FLOOR_PINNED.has(id)) {
        expect(FOLLOW_UPS[`${l}:${id}`], `${l}:${id} must stay a pinned follow-up`).toBeTruthy();
        continue;
      }
      expect(at(catalogue(l, ns!), rest.join('.')) as string, `${l}:${id}`).toMatch(SHOWS_FLOOR);
    }
  });

  it('should show the floor beside any literal rate in any catalogue, outside the pins', () => {
    const found: string[] = [];
    for (const l of LOCALES)
      for (const ns of namespaces(l))
        for (const [path, text] of leaves(catalogue(l, ns))) {
          if (!LITERAL_RATE.test(text) || SHOWS_FLOOR.test(text)) continue;
          if (!FLOOR_PINNED.has(`${ns}:${path}`))
            found.push(`${l}:${ns}:${path} — ${text.slice(0, 80)}`);
          else expect(FOLLOW_UPS[`${l}:${ns}:${path}`], `${l}:${ns}:${path} pinned`).toBeTruthy();
        }
    expect(found).toEqual([]);
  });

  it.each(LOCALES)('should render the floor beside the rate in the %s fee texts', (l) => {
    const values = buildAllFeeValues(FEES, l);
    for (const [ns, key] of [
      ['landing-b2c', 'catch.feeParagraph'],
      ['faq', 'items.catch.answer'],
    ] as const) {
      const id = `${ns}.${key}`;
      const messages = { [id]: at(catalogue(l, ns), key) as string };
      const rendered = createIntl({ locale: l, messages }, createIntlCache()).formatMessage(
        { id },
        values.get(id)
      );
      expect(rendered, `${l} ${id}`).toMatch(/0[.,]39\s?%[^.]{0,60}0[.,]25/);
    }
  });

  it('should tell a real floor from a stray 0.25 (positive and negative controls)', () => {
    expect(SHOWS_FLOOR.test('the gold issuer charges 0.25%.')).toBe(false);
    expect(SHOWS_FLOOR.test('on $1,000.25')).toBe(false);
    expect(SHOWS_FLOOR.test('minimum $0.25')).toBe(true);
    expect(SHOWS_FLOOR.test('mínimo de R$ 0,25')).toBe(true);
    expect(SHOWS_FLOOR.test('mindestens 0,25 €')).toBe(true);
    expect(LITERAL_RATE.test('0,39 Prozent')).toBe(true);
  });
});
