/**
 * P36 (`5.1194`, `5.1195`; DR-2026-12-29-webapp-p35-p36-founder-answers): the claim families a
 * pre-launch site may not state as live, in four languages. Shared by `prelaunchClaims.test.ts`
 * (catalogues, apps/web and email source literals) and `searchTextHonesty.test.ts` (llms.txt).
 * Stems measured in P36 Simulation 1 (`p36-sim/g1.mjs` in the private docs); "taggleich" added
 * when the build found /about's German pitch slipping past "am selben Tag".
 */
export const CLAIM_FAMILIES: Readonly<Record<string, RegExp>> = {
  deploy:
    /\bdeploy|earning systems|sistemas que geram retorno|sistemas que generan retornos|renditeerzeugend|colocamos pra trabalhar|ponemos a trabajar|setzen nur ein/i,
  usesProtocols:
    /\bwe (?:only )?use [^.]{0,30}protocols|protocols we use|protocolos que usamos|usamos apenas protocolos|solo usamos protocolos|nutzen nur gepr[uü]fte|alle protokolle, die wir nutzen/i,
  monitoring:
    /24\/7|around the clock|\bwe monitor|\bmonitored\b|monitoramos|monitoradas|24 horas por dia|monitorizamos|se monitorizan|las 24 horas|rund um die uhr|wir [uü]berwachen|[uü]berwacht/i,
  instant:
    /\binstant(?:ly)?\b|\bimmediate(?:ly)?\b|same-day|one tap|na hora|instant[aâ]ne|imediat|no mesmo dia|um toque|al instante|instant[aá]ne|inmediat|el mismo d[ií]a|un toque|\bsofort|am selben tag|taggleich|ein tipp/i,
  lockups:
    /no lock-?ups?|no penalt|sem bloqueios|sem multas?\b|sin bloqueos|sin penalizaci|keine sperrfristen|ohne strafen|keine strafen/i,
  rebalancing:
    /automatic(?:ally)? rebalanc|rebalanceamento autom|rebalanceo autom|automatisch(?:es)? rebalanc/i,
  guarantee:
    /risk-free|sem risco|sin riesgo|risikofrei|guaranteed (?:returns?|safety)|retorno garantido|rentabilidad garantizada|garantierte rendite|your money is safe/i,
  available:
    /\btoday,? you can (?:send|invest|earn)|hoje,? voc[eê] pode (?:enviar|investir)|hoy,? puedes (?:enviar|invertir)|heute kannst du (?:digitale|investieren)/i,
};

/**
 * A negation just before the claim, in the same clause ("we don't promise guaranteed returns",
 * "Não existe retorno garantido", "No sin riesgo"). A comma, colon or sentence end closes the
 * clause, so "No fees, monitored 24/7" is still a claim. The word must stand alone: "nicht-verwahrend"
 * (non-custodial) is a compound, not a negation (found while building P36).
 */
const NEGATOR =
  /(?:\b(?:not|no|never|nobody|don't|doesn't|won't|não|nem|nunca|ninguém|nenhum|ningún|ninguna|nadie|nicht|kein\w*|niemals|niemand)(?=\s))[^.!?,;:]{0,30}$/i;

export interface ClaimHit {
  family: string;
  match: string;
}

/** Every family that the text states as a claim; a negated mention is not a claim. */
export function claimHits(text: string): ClaimHit[] {
  const plain = text.replaceAll('*', '');
  const hits: ClaimHit[] = [];
  for (const [family, re] of Object.entries(CLAIM_FAMILIES)) {
    const global = new RegExp(re.source, 'gi');
    for (const m of plain.matchAll(global)) {
      const before = plain.slice(Math.max(0, (m.index ?? 0) - 60), m.index);
      if (NEGATOR.test(before)) continue;
      hits.push({ family, match: m[0] });
      break;
    }
  }
  return hits;
}
