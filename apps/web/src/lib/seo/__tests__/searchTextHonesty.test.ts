/**
 * Register 5.775 (founder approval 2026-11-05, audit/WORDING_PACKAGE_5775_2026-11-05.md in the
 * private docs): three texts said more than the site can back up.
 *   (a) the business page's "No minimum balances" beside Full Throttle's minimum — on inspection a
 *       catalogue key no code reads, so it is deleted; an unqualified "no minimum" must not return;
 *   (b) the protocols page's search/share descriptions ("diBoaS connects you to…", "…which DeFi
 *       protocols diBoaS uses") — the page lists what diBoaS RESEARCHED and what the strategies use;
 *   (c) the strategies page's search title named "Investment" strategies — a regulated service the
 *       site does not offer (the structured data dropped the word in step 2).
 * (e), the es/de Safe Harbor text, is held by the GENIUS wall itself (its two exceptions are gone).
 * Sixth audit (2026-11-05): plurals/inflections of "no minimum" in EVERY catalogue, a wider list
 * of overstating verbs, and the strategies share titles too.
 * Plan P34 (2026-12-29, `5.1136`): `/strategies` is removed, so (c) and the strategies table heading
 * left with it; `llms.txt` may not name a retired strategy or the removed page.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { claimHits } from '../../i18n/__tests__/prelaunchFamilies';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const ROOT = join(__dirname, '../../../../../..');
const TRANSLATIONS = join(ROOT, 'packages/i18n/translations');
const catalogue = (locale: string, ns: string) =>
  JSON.parse(readFileSync(join(TRANSLATIONS, locale, `${ns}.json`), 'utf8'));
const source = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const strings = (o: unknown): string[] =>
  typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [];

const INVESTMENT = /invest|anlage|inversi/i;
/**
 * Verbs that say diBoaS connects people's money to the protocols (wider than "connects"). A
 * protocol connecting ITS lenders and borrowers (Morpho: "Conecta credores…") is not the claim.
 */
const OVERSTATES =
  /\bconnects? you\b|\blinks? you\b|\bgives? you access\b|\bconecta (?:você|voce)\b|\bte conecta\b|\bdiBoaS conecta\b|\bliga você\b|\bverbindet dich\b|\bdiBoaS verbindet\b|\bbringt dein Geld\b|dein Geld berührt|\byour money (goes|touches|may touch)\b|\bseu dinheiro (vai|pode tocar)\b|\btu dinero (va|puede tocar)\b|\bdein Geld (geht|berühren kann)\b/i;
/** "No minimum" in any number or inflection; "en cuenta" ("keep in mind") is not the account. */
const NO_MINIMUM =
  /\b(no minimums?|zero minimums?|sem saldos? m[ií]nimos?|sin saldos? m[ií]nimos?|kein(?:e|en)? mindest\w*)\b[^.]*/i;
const namesAccount = (sentence: string) =>
  /\baccount\b|\b(?:na|da) conta\b|\bconta\b|\b(?:en|de) la cuenta\b|\bkonto\b/i.test(sentence);

describe('5.775 — search and share texts say only what the site backs up', () => {
  it.each([
    'No hidden fees. No minimum balances.',
    'No minimums.',
    'Sin saldos mínimos.',
    'Keine Mindestguthaben.',
    'Sin saldo mínimo, tenlo en cuenta.',
  ])('should flag an unqualified "no minimum" in "%s" (positive control)', (text) => {
    const hit = text.match(NO_MINIMUM)?.[0] ?? '';
    expect(hit !== '' && !namesAccount(hit)).toBe(true);
  });

  it.each(LOCALES)('should name the ACCOUNT wherever a %s catalogue says "no minimum"', (l) => {
    const dir = join(TRANSLATIONS, l);
    const files = readdirSync(dir, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(30);
    for (const file of files) {
      for (const text of strings(JSON.parse(readFileSync(join(dir, file), 'utf8')))) {
        const hit = text.match(NO_MINIMUM)?.[0];
        if (hit) expect(namesAccount(hit), `${l}/${file}: ${hit}`).toBe(true);
      }
    }
  });

  it.each(LOCALES)(
    'should describe the %s protocols page as researched, never as connecting money',
    (l) => {
      const { description, ogDescription } = catalogue(l, 'protocols').seo;
      for (const text of [description, ogDescription] as string[]) {
        expect(text).toMatch(/research|pesquis|investigad|recherch/i);
        expect(text).not.toMatch(OVERSTATES);
      }
    }
  );

  it('should flag each overstating verb (positive control)', () => {
    for (const text of [
      'diBoaS connects you to protocols',
      'and links you to them',
      'gives you access to DeFi',
      'Veja pra onde seu dinheiro vai',
      'bringt dein Geld dorthin',
      'O diBoaS conecta você a protocolos',
      'diBoaS te conecta con protocolos',
      'diBoaS verbindet dich mit Protokollen',
    ]) {
      expect(text, text).toMatch(OVERSTATES);
    }
  });

  // 5.792 (founder approval 2026-11-05, audit/WORDING_PACKAGE_5792_PUBLIC_CLAIMS_2026-11-05.md):
  // the protocols page and the strategies table heading said "your money may touch" / "where your
  // money goes"; the whole protocols catalogue and that heading are now held to the same verbs.
  it.each(LOCALES)('should keep every %s protocols text free of money-connecting verbs', (l) => {
    for (const text of strings(catalogue(l, 'protocols')))
      expect(text, text.slice(0, 80)).not.toMatch(OVERSTATES);
  });

  // llms.txt is read by AI crawlers: it says only what is live (5.792).
  /** The ten retired diBoaS strategy names (P34, 5.1136), hyphenated forms included. */
  const RETIRED_STRATEGY_NAME =
    /Safe[ -]Harbor|Stable[ -]Growth|Goal[ -]Keeper|Steady[ -]Progress|Patient[ -]Builder|Balanced[ -]Builder|Steady[ -]Compounder|Wealth[ -]Accelerator|Full[ -]Harvest|Full[ -]Throttle/;
  const LLMS_OVERCLAIMS =
    /free and instant|investment strateg|AI-powered|buy and hold|send, save, invest|send and receive money/i;

  it('should keep llms.txt to what is live today', () => {
    const llms = source('apps/web/public/llms.txt');
    expect(llms).toContain('No real-money features are live.');
    expect(llms).not.toMatch(LLMS_OVERCLAIMS);
    // P34 (5.1136): the retired strategies and their removed page are not offered to crawlers.
    expect(llms).not.toMatch(RETIRED_STRATEGY_NAME);
    expect(llms).not.toMatch(/\/strategies\b/);
  });

  // P36 G1 (PRELAUNCH-CLAIMS-1): no line states a pre-launch claim as live. Pinned by its exact
  // text: the Learn payment-history line, whose stories are the history of instant payments
  // (educational). Any other text on that line, or a change to it, is read like every other line.
  const EDUCATIONAL_LLMS_LINES = new Set(['64b426ac30e1ef60']);
  it('should state no pre-launch claim family on any llms.txt line', () => {
    const sha16 = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
    const lines = source('apps/web/public/llms.txt').split('\n');
    const pinned = lines.filter((line) => EDUCATIONAL_LLMS_LINES.has(sha16(line)));
    expect(pinned.length, 'the pinned educational line is gone or changed: read it again').toBe(1);
    const found = lines
      .filter((line) => !EDUCATIONAL_LLMS_LINES.has(sha16(line)))
      .flatMap((line) => claimHits(line).map((h) => `${h.family}: ${line}`));
    expect(found).toEqual([]);
    expect(claimHits('diBoaS monitors every position 24/7.').length).toBeGreaterThan(0);
  });

  it('should flag each llms.txt overclaim (positive control)', () => {
    for (const t of [
      'Send and receive money globally, free and instant',
      'Goal-driven investment strategies',
      'AI-powered financial guidance',
      'Buy and hold digital assets',
    ]) {
      expect(t, t).toMatch(LLMS_OVERCLAIMS);
    }
  });
});
