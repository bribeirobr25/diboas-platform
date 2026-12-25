/**
 * The calculators that open inside a talk or a story (docs #415). The tool page and the panel read the same settings
 * here, so that the same numbers give the same result in both places.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import type { CalculatorInput } from '@/lib/compound-interest';
import { COMPOUND_TOOL_DEFAULTS, type CompoundToolKey } from './constants';

/** `compound-lesson` is Talk 1's own form of the calculator: no exchange rates, its own names for the lines. */
export type PanelTool = 'compound-lesson' | 'compound-interest' | 'goal-savings';

interface Panel {
  /** The tool page behind it. */
  href: `/tools/${CompoundToolKey}`;
  /** The texts and text blocks its words come from: only these go to the browser. */
  texts: readonly string[];
}

const COMPOUND_TEXTS = [
  'tools-shared.contextual',
  'tools-shared.inputs',
  'tools-shared.labels.usdEquivalent',
  'tools-shared.scenarios.usdSuffix',
  'learn-compound-interest.calculator',
  'learn-compound-interest.lesson.lastUpdated',
] as const;

export const PANELS: Readonly<Record<PanelTool, Panel>> = {
  'compound-lesson': {
    href: '/tools/compound-interest',
    texts: [...COMPOUND_TEXTS, 'learn.redesign.lessonCalculator'],
  },
  'compound-interest': { href: '/tools/compound-interest', texts: COMPOUND_TEXTS },
  'goal-savings': { href: '/tools/goal-savings', texts: COMPOUND_TEXTS },
};

export interface CompoundToolSettings {
  engine: 'tool';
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
    recurringSliderMax: recurringSliderMax[locale],
    initialInput: { amount: amount[locale], cadence, years, locale },
  };
}
