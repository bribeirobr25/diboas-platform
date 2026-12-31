/** What the tests of every panel share (gate TOOL-PANEL-1): the approved words and the way a panel is drawn. */
import { render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import type { SupportedLocale } from '@diboas/i18n/server';
import type { PanelTool } from '@/lib/tools/panels';

/** By hand, as the founder approved them on 2026-12-25 (L13_TEXTS_415). */
export const OPEN: Record<PanelTool, Record<string, string>> = {
  'compound-lesson': {
    en: 'Try the compound interest example',
    'pt-BR': 'Experimentar o exemplo de juros compostos',
    es: 'Probar el ejemplo de interés compuesto',
    de: 'Zinseszins-Beispiel ausprobieren',
  },
  'compound-interest': {
    en: 'Try: Compound Interest',
    'pt-BR': 'Experimentar: Juros compostos',
    es: 'Probar: Interés compuesto',
    de: 'Ausprobieren: Zinseszins',
  },
  'goal-savings': {
    en: 'Try: Goal-Based Savings',
    'pt-BR': 'Experimentar: Poupança por metas',
    es: 'Probar: Ahorro por metas',
    de: 'Ausprobieren: Zielsparen',
  },
  'money-jobs': {
    en: 'Try: Money Jobs',
    'pt-BR': 'Experimentar: Dinheiro com Função',
    es: 'Probar: Dinero con Función',
    de: 'Ausprobieren: Geld mit Aufgabe',
  },
  'budget-example': {
    en: 'Try a budget example',
    'pt-BR': 'Experimentar um exemplo de orçamento',
    es: 'Probar un ejemplo de presupuesto',
    de: 'Ein Haushaltsbeispiel ausprobieren',
  },
  'currency-depreciation': {
    en: 'Try: Currency Depreciation',
    'pt-BR': 'Experimentar: Desvalorização cambial',
    es: 'Probar: Depreciación monetaria',
    de: 'Ausprobieren: Währungs-Wertverlust',
  },
  'inflation-impact': {
    en: 'Try: Inflation Impact',
    'pt-BR': 'Experimentar: Impacto da inflação',
    es: 'Probar: Impacto de la inflación',
    de: 'Ausprobieren: Inflations-Impact',
  },
  'asset-history': {
    en: 'Try: Asset History',
    'pt-BR': 'Experimentar: Histórico de ativos',
    es: 'Probar: Historial de activos',
    de: 'Ausprobieren: Vermögensverlauf',
  },
  // docs #481 §6 action.panel (plan L29 B3, BAR's overnight delegation 8234973093).
  'payment-paths': {
    en: 'Shall we compare the payments?',
    'pt-BR': 'Vamos comparar os pagamentos?',
    es: '¿Comparamos los pagos?',
    de: 'Wollen wir die Zahlungen vergleichen?',
  },
};
export const EVERYWHERE: Record<string, string[]> = {
  en: [
    "Explore an example without leaving this page. These are the tool's own starting numbers; use invented ones if you like.",
    'Close calculator',
    'Open the complete tool on the website',
  ],
  'pt-BR': [
    'Explore um exemplo sem sair desta tela. Estes são os números iniciais da própria ferramenta; se quiser, use valores inventados.',
    'Fechar ferramenta',
    'Abrir a ferramenta completa no site',
  ],
  es: [
    'Explora un ejemplo sin salir de esta página. Estas son las cifras iniciales de la propia herramienta; si quieres, usa cifras inventadas.',
    'Cerrar herramienta',
    'Abrir la herramienta completa en la web',
  ],
  de: [
    'Probiere ein Beispiel aus, ohne diese Seite zu verlassen. Das sind die Startwerte des Rechners; du kannst auch ausgedachte Beträge verwenden.',
    'Rechner schließen',
    'Vollständigen Rechner auf der Website öffnen',
  ],
};
/** Strategy names of the tool pages, promises, advice, pressure, sign-up. "Optimistic" names a hope, "your bank" a judgement. */
export const NEVER =
  /strateg|estrat[eé]gi|envelope|conservative|conservador|konservativ|optimis|otimis|optimist|your bank|(seu|tu) banco|deine bank|guaranteed|garantid[oa]\b|garantizad|garantiert(?!e)|you should|voc[eê] dever?ia|deber[ií]as|du solltest|e-?mail|sign up|cadastr|reg[ií]strate|anmeld|share|compartilh|compart[ie]|teilen/i;
/** No asset and no currency is praised as a shelter. */
export const SHELTER =
  /protect|proteg|prote[cç]|schütz|schutz|safe|segur[oa]|(?<!un)sicher|haven|refúgio|refugio|hafen/i;
export const AMOUNT_ERROR: Record<string, string> = {
  en: 'Enter an amount like 1,500 or 1,500.50.',
  'pt-BR': 'Digite um valor como 1.500 ou 1.500,50.',
  es: 'Escribe un importe como 1.500 o 1.500,50.',
  de: 'Gib einen Betrag wie 1.500 oder 1.500,50 ein.',
};

/** Everything read or heard: texts, names and explanations. */
export const words = (root: Element) =>
  [
    ...[...root.querySelectorAll('*')].flatMap((el) => [
      ...[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? ''),
      ...['aria-label', 'title', 'alt', 'aria-valuetext', 'placeholder'].map(
        (name) => el.getAttribute(name) ?? ''
      ),
    ]),
  ].filter((text) => text.trim() !== '');

/** A text that is asked for and missing stops the test, also one nobody sees. */
export const withTexts = (
  locale: SupportedLocale,
  messages: Record<string, string>,
  ui: React.ReactNode
) =>
  render(
    <IntlProvider
      locale={locale}
      messages={messages}
      onError={(err) => {
        throw err;
      }}
    >
      {ui}
    </IntlProvider>
  );
