/** What no text of a story timeline may say or look like, in any of the four languages. */
/** Advice and price promises. Denials ("did not guarantee", "no predictions") pass. */
export const ADVICE = new RegExp(
  [
    'safe (choice|investment|haven)|guaranteed (return|profit|gain|growth)|(price|value) will (rise|increase|grow|go up)|you should (buy|sell|invest)|buy(ing)? gold now|good time to (buy|invest)|risk-free',
    'retornos? garantidos?|investimento seguro|porto seguro|(preço|valor) vai (subir|aumentar)|você deve(ria)? (comprar|vender|investir)|compre ouro|sem risco',
    'rentabilidad garantizada|rendimientos? garantizados?|inversión segura|valor refugio|(precio|valor) (subirá|aumentará|va a subir)|deberías (comprar|vender|invertir)|compra oro|sin riesgo',
    'garantierte[nrs]? (Rendite|Ertr|Gewinn)|sichere (Anlage|Investition|Wahl)|sicherer Hafen|(Preis|Wert) wird (steigen|zunehmen)|du solltest (kaufen|verkaufen|investieren)|kaufe? (jetzt )?Gold|risikofrei',
  ].join('|'),
  'i'
);
/** Dashes as punctuation, and a space before a percent sign. */
export const HOUSE_STYLE = /[\u2013\u2014]|\d[\s\u00a0\u202f]+%/;

/** How each language says that a picture was made with AI, in its caption (approved with the texts of docs #464). */
export const AI_SAID: Record<string, RegExp> = {
  en: /AI-generated/,
  'pt-BR': /gerada por IA/,
  es: /generada con IA/,
  de: /KI-generiert/,
};
