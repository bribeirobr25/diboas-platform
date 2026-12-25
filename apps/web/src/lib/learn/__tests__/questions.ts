/** What readers ask the Learn search, in four languages, and the entries that must be among the answers. Written by hand. */
import type { SupportedLocale } from '@diboas/i18n/server';

const ASKED: (Record<SupportedLocale, string> & { must: string[] })[] = [
  {
    en: 'save money',
    'pt-BR': 'guardar dinheiro',
    es: 'ahorrar dinero',
    de: 'Geld sparen',
    must: ['talk:pay-yourself-first'],
  },
  {
    en: 'conversation about saving',
    'pt-BR': 'papo sobre guardar dinheiro',
    es: 'charla sobre ahorrar',
    de: 'Gespräch über Sparen',
    must: ['talk:pay-yourself-first'],
  },
  {
    en: 'gold',
    'pt-BR': 'ouro',
    es: 'oro',
    de: 'Gold',
    must: ['story:gold-history'],
  },
  {
    en: 'growth example',
    'pt-BR': 'exemplo de crescimento',
    es: 'ejemplo de crecimiento',
    de: 'Beispiel Wachstum',
    must: ['story:growth-is-not-a-straight-line'],
  },
  {
    en: 'inflation calculator',
    'pt-BR': 'calculadora de inflação',
    es: 'calculadora de inflación',
    de: 'Inflationsrechner',
    must: ['tool:inflation-impact'],
  },
  {
    en: 'inflation',
    'pt-BR': 'inflacao',
    es: 'inflacion',
    de: 'Inflation',
    must: [
      'story:gold-history',
      'story:monetary-reforms',
      'story:germany-hyperinflation-1923',
      'tool:inflation-impact',
    ],
  },
  {
    en: 'debt',
    'pt-BR': 'dívida',
    es: 'deudas',
    de: 'Schulden',
    must: ['talk:clearing-debt'],
  },
  {
    en: 'credit card',
    'pt-BR': 'cartão de crédito',
    es: 'tarjeta de crédito',
    de: 'Kreditkarte',
    must: ['talk:clearing-debt'],
  },
  {
    en: 'budget',
    'pt-BR': 'orçamento',
    es: 'presupuesto',
    de: 'Budget',
    must: ['talk:seventy-percent', 'tool:money-jobs'],
  },
  {
    en: 'dollar',
    'pt-BR': 'dólar',
    es: 'dólar',
    de: 'Dollar',
    must: ['tool:currency-depreciation'],
  },
  {
    en: 'card fees',
    'pt-BR': 'taxas de cartão',
    es: 'comisiones de tarjeta',
    de: 'Kartengebühren',
    must: ['tool:card-fees'],
  },
  {
    en: 'bitcoin',
    'pt-BR': 'bitcoin',
    es: 'bitcoin',
    de: 'Bitcoin',
    must: ['story:bitcoin-history'],
  },
  {
    en: 'franklin',
    'pt-BR': 'franklin',
    es: 'franklin',
    de: 'Franklin',
    must: ['story:franklin-compound-interest'],
  },
  {
    en: 'compound interest',
    'pt-BR': 'juros compostos',
    es: 'interés compuesto',
    de: 'Zinseszins',
    must: ['talk:compound-interest', 'story:franklin-compound-interest', 'tool:compound-interest'],
  },
  {
    en: 'emergency fund',
    'pt-BR': 'reserva de emergência',
    es: 'fondo de emergencia',
    de: 'Notgroschen',
    must: ['tool:emergency-fund'],
  },
];

export const QUESTIONS = Object.fromEntries(
  (['en', 'pt-BR', 'es', 'de'] as const).map((l) => [
    l,
    ASKED.map((a) => ({ q: a[l], must: a.must })),
  ])
) as Record<SupportedLocale, { q: string; must: string[] }[]>;
