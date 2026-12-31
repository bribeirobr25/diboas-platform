/**
 * The calculators that open inside a talk or a story (docs #415). The tool page and the panel read the same settings
 * here, so that the same numbers give the same result in both places.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import type { CalculatorInput } from '@/lib/compound-interest';
import { COMPOUND_TOOL_DEFAULTS, type CompoundToolKey } from './constants';

/**
 * `compound-lesson` is Talk 1's own form of the calculator: no exchange rates, its own names for the lines.
 * `budget-example` is Money Jobs under the name that Talk 6, about debt, gives it.
 */
export type PanelTool =
  | 'compound-lesson'
  | 'compound-interest'
  | 'goal-savings'
  | 'money-jobs'
  | 'budget-example'
  | 'currency-depreciation'
  | 'inflation-impact'
  | 'asset-history'
  | 'payment-paths';

/** The year of a history story, or the several cases it tells. */
export type NotCalculated = number | 'cases';

interface Panel {
  /** The tool page behind it. */
  href: `/tools/${CompoundToolKey | 'money-jobs' | 'currency-depreciation' | 'inflation-impact' | 'asset-history' | 'payment-paths'}`;
  /** The texts and text blocks its words come from: only these go to the browser. */
  texts: readonly string[];
  /** The calculator reads rates: its page brings them along. */
  needsMarketData: boolean;
}

/** The panel's own words, whatever opens in it. */
const PANEL_TEXTS = ['open', 'lead', 'close', 'loading', 'error', 'retry', 'fullTool'].map(
  (key) => `tools-shared.contextual.${key}`
);
const COMPOUND_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.contextual.lessonDiffers',
  'tools-shared.contextual.compound',
  'tools-shared.inputs',
  'tools-shared.labels.usdEquivalent',
  'tools-shared.scenarios.usdSuffix',
  'learn-compound-interest.calculator',
  'learn-compound-interest.lesson.lastUpdated',
];
const MONEY_JOBS_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.inputs.amountInvalid',
  ...[
    'contextual',
    'inputs.incomeLabel',
    'inputs.essentialsLabel',
    'inputs.essentialsHelp',
    'inputs.savingsLabel',
    'inputs.savingsHelp',
    'headline.kicker',
    'jobs.essentials.label',
    'jobs.working.label',
    'jobs.emergencyFund.label',
    'band.explainer',
    'dignity.headline',
    'dignity.body',
    'disclaimer',
  ].map((key) => `tools-money-jobs.${key}`),
];

const CURRENCY_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.inputs.amountInvalid',
  ...[
    'followsChoice',
    'recentData',
    'compound.rateNote',
    'compound.costNote',
    'compound.disclaimer',
  ].map((key) => `tools-shared.contextual.${key}`),
  ...[
    'contextual',
    'inputs.currencyLabel',
    'inputs.amountLabel',
    'inputs.yearsLabel',
    'output.cashLabel',
    'output.depSourceForward',
    'output.depSourcePeg',
  ].map((key) => `tools-currency-depreciation.${key}`),
];
const INFLATION_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.inputs.amountInvalid',
  ...['followsChoice', 'recentData', 'recentDataCases'].map(
    (key) => `tools-shared.contextual.${key}`
  ),
  ...[
    'contextual',
    'inputs.amountLabel',
    'inputs.yearsLabel',
    'inputs.countryLabel',
    'inputs.countryHelp',
    'inputs.countryOptions',
  ].map((key) => `tools-inflation-impact.${key}`),
];
const ASSET_HISTORY_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.inputs.amountInvalid',
  'tools-shared.confidence',
  'tools-shared.contextual.compound.costNote',
  // In full: Inflation Impact has an unread text of the same short name.
  'tools-asset-history.output.uncertaintyLow',
  ...[
    'contextual',
    'inputs',
    'output.startMonth',
    'output.uncertaintyMedium',
    'output.uncertaintyMediumOnce',
    'output.uncertaintyLowOnce',
    'resultMoment.eyebrow',
    'resultMoment.heroCaption',
    'resultMoment.investedLabel',
    'resultMoment.contributedMonths',
    'resultMoment.rangeLabel',
    'resultMoment.pastPerformance',
    'states',
  ].map((key) => `tools-asset-history.${key}`),
];

/** Calculator 12 in talk D (plan L29 B3): the page's own form and results, and its disclaimer; not its SEO or hero. */
const PAYMENT_PATHS_TEXTS = [
  ...PANEL_TEXTS,
  'tools-shared.inputs.amountInvalid',
  ...[
    'disclaimer',
    'mode',
    'input',
    'funding',
    'details',
    'debt',
    'output',
    'difference',
    'errors',
    'currency',
    'action',
  ].map((key) => `tools-payment-paths.${key}`),
];

export const PANELS: Readonly<Record<PanelTool, Panel>> = {
  'compound-lesson': {
    href: '/tools/compound-interest',
    texts: [...COMPOUND_TEXTS, 'learn.redesign.lessonCalculator'],
    needsMarketData: true,
  },
  'compound-interest': {
    href: '/tools/compound-interest',
    texts: COMPOUND_TEXTS,
    needsMarketData: true,
  },
  'goal-savings': { href: '/tools/goal-savings', texts: COMPOUND_TEXTS, needsMarketData: true },
  'money-jobs': { href: '/tools/money-jobs', texts: MONEY_JOBS_TEXTS, needsMarketData: false },
  'budget-example': { href: '/tools/money-jobs', texts: MONEY_JOBS_TEXTS, needsMarketData: false },
  'currency-depreciation': {
    href: '/tools/currency-depreciation',
    texts: CURRENCY_TEXTS,
    needsMarketData: true,
  },
  'inflation-impact': {
    href: '/tools/inflation-impact',
    texts: INFLATION_TEXTS,
    needsMarketData: true,
  },
  // Its prices are fetched when it opens: no page carries them along.
  'asset-history': {
    href: '/tools/asset-history',
    texts: ASSET_HISTORY_TEXTS,
    needsMarketData: false,
  },
  'payment-paths': {
    href: '/tools/payment-paths',
    texts: PAYMENT_PATHS_TEXTS,
    needsMarketData: false,
  },
};

export interface CompoundToolSettings {
  engine: 'tool';
  /** Sent as `tool_key` with the calculator's analytics, like the eight other tools (L33 A2). */
  toolKey: CompoundToolKey;
  recurringSliderMax: number;
  initialInput: CalculatorInput;
}

export function compoundToolSettings(
  tool: CompoundToolKey,
  locale: SupportedLocale
): CompoundToolSettings {
  const { amount, cadence, years, recurringSliderMax } = COMPOUND_TOOL_DEFAULTS[tool];
  return {
    engine: 'tool',
    toolKey: tool,
    recurringSliderMax: recurringSliderMax[locale],
    initialInput: { amount: amount[locale], cadence, years, locale },
  };
}
