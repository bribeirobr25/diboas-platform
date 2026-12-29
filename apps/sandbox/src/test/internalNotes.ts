/** Words that only internal notes use. No published file of the Practice page may carry them. */
export const INTERNAL_WORDS =
  /\b(?:docs|PR|issue|see|review) #\d|internal review|notForProduction|diboas-(?:docs|media|platform)|\/Users\/|\/private\/(?:tmp|var)|\bPoC\b|founder|\bP2\d\b|\bDR-20\d\d|\bauditor|\breviewer\b|\bbatch [A-Z]\b|\bClaude\b|\bstep\d\.mjs/i;
