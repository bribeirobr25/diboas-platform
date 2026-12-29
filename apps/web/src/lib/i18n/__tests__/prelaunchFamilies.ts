/**
 * P36 (`5.1194`, `5.1195`; DR-2026-12-29-webapp-p35-p36-founder-answers): the claim families a
 * pre-launch site may not state as live, in four languages. Shared by `prelaunchClaims.test.ts`
 * (catalogues, apps/web and email source text) and `searchTextHonesty.test.ts` (llms.txt).
 * Stems measured in P36 Simulation 1 (`p36-sim/g1.mjs` in the private docs), widened after the
 * implementation audit (inflections, synonyms, spacing and look-alike characters).
 */
export type ClaimLocale = 'en' | 'pt-BR' | 'es' | 'de';

export const CLAIM_FAMILIES: Readonly<Record<string, RegExp>> = {
  deploy:
    /\bdeploy|earning systems|sistemas que geram retorno|sistemas que generan retornos|renditeerzeugend|colocamos (?:pra|para) trabalhar|ponemos a trabajar|setzen nur ein, was|(?<!\bbanks? )\bput (?:your|idle|the) (?:money|cash|savings) to work/i,
  usesProtocols:
    /\bwe (?:only )?use [^.]{0,30}protocols|protocols we use|protocolos que usamos|(?:usamos|utilizamos) (?:apenas |solo |sólo |só )?protocolos|wir nutzen (?:nur )?(?:gepr[uü]fte|etablierte|auditierte) protokolle|nutzen nur gepr[uü]fte|alle protokolle, die wir nutzen/i,
  monitoring:
    /24 ?[/x×] ?7|around the clock|\bwe monitor|\bmonitored\b|\bwatched 24|monitoramos|monitoradas|24 horas por dia|monitorizamos|se monitorizan|las 24 horas|rund[ -]um[ -]die[ -]uhr|wir [uü]berwachen|[uü]berwacht/i,
  instant:
    /\binstant(?:ly)?\b|\bimmediate(?:ly)?\b|same[ -]day|within minutes|one tap|na hora|instant[aâ]ne|imediat|no mesmo dia|um toque|sem car[eê]ncia|al instante|al momento|instant[aá]ne|inmediat|el mismo d[ií]a|un toque|\bsofort|am selben tag|taggleich|mit einem (?:finger)?tipp/i,
  lockups:
    /no[ -]lock-?ups?|no (?:early[ -]exit |diboas )?penalt|penalty[ -]free|without (?:a |any )?penalt|free of penalt|sem bloqueios|sem multas?\b|sin bloqueos|sin penalizaci|keine sperrfrist(?:en)?\b|ohne strafen?\b|(?<!sonst )keine strafen?\b/i,
  rebalancing:
    /automatic(?:ally)? rebalanc|rebalanc\w* [^.]{0,30}automatically|rebalanceamento autom|rebalanceo autom|rebalance\w* [^.]{0,30}autom[aá]ticamente|automatisch(?:es)? rebalanc/i,
  guarantee:
    /risk[ -]?free|sem risco|sin riesgo|risikofrei|guaranteed (?:returns?|safety|yield|income)|(?:retornos?|rendimentos?|lucros?) garantid|garantimos|rentabilidad garantizada|garantizamos|garantierte[rn]? (?:rendite|ertrag)|your money is (?:always )?safe|seu dinheiro est[aá] (?:sempre )?seguro|tu dinero est[aá] (?:siempre )?seguro|dein geld ist (?:immer )?sicher/i,
  available:
    /\btoday,? you can (?!only\b|practi[cs]e\b|try\b)\w+|hoje,? voc[eê] (?:j[aá] )?pode (?!experimentar|testar|praticar)\w+|hoy,? (?:ya )?puedes (?!probar|practicar)\w+|heute kannst du (?!nur\b|(?:aus)?probieren|üben)\w+/i,
};

/** Look-alike characters and markup that must not hide a claim. */
export function normaliseClaimText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013]/g, '-')
    .replace(/\u00ad|\u200b|\u200c|\u200d|\u2060|\ufeff/g, '')
    .replace(/[*_]/g, '');
}

/** Negation words per language. Portuguese "no" is "in the", never a negation. */
const NEGATORS: Record<ClaimLocale, string> = {
  en: "not|no|never|nobody|don't|doesn't|won't|isn't|aren't",
  'pt-BR': 'não|nem|nunca|ninguém|nenhum|nenhuma',
  es: 'no|nunca|ningún|ninguna|nadie|tampoco',
  de: 'nicht|kein\\w*|niemals|nie|niemand',
};
/** Turns of phrase that start with a negation word but affirm the claim. */
const AFFIRMING =
  /(?:not (?:only|just)|no (?:more|one else|other)|nobody else|never (?:wait|worry|miss|been)|não só|nunca foi|no solo|no sólo|nadie más|nicht nur|nie wieder|niemand sonst)/i;
/** What closes a clause: punctuation, a dash, a line break, an ellipsis or "and". */
const CLAUSE_END = /[.!?,;:\n—…]|\s-\s|\b(?:and|e|y|und)\b/i;
/** A negation after the claim ("Risk-free returns do not exist"). */
const NEGATED_AFTER =
  /^[^.!?\n]{0,25}\b(?:do(?:es)? not exist|don't exist|is a myth|não existem?|no existen?|gibt es nicht)/i;

export interface ClaimHit {
  family: string;
  match: string;
}

/** Every family that the text states as a claim; a negated mention is not a claim. */
export function claimHits(text: string, locale: ClaimLocale = 'en'): ClaimHit[] {
  const plain = normaliseClaimText(text);
  const negator = new RegExp(`(?:^|[^\\p{L}'])(?:${NEGATORS[locale]})(?=\\s)`, 'iu');
  const hits: ClaimHit[] = [];
  for (const [family, re] of Object.entries(CLAIM_FAMILIES)) {
    for (const m of plain.matchAll(new RegExp(re.source, 'gi'))) {
      const start = m.index ?? 0;
      const after = plain.slice(start + m[0].length, start + m[0].length + 60);
      if (NEGATED_AFTER.test(after)) continue;
      // The clause before the claim, up to 40 characters.
      const parts = plain.slice(Math.max(0, start - 40), start).split(CLAUSE_END);
      const clause = parts[parts.length - 1];
      if (negator.test(clause) && !AFFIRMING.test(clause)) continue;
      hits.push({ family, match: m[0] });
      break;
    }
  }
  return hits;
}
