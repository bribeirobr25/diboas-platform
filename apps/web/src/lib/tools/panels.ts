/**
 * The calculators that open inside a talk or a story (docs #415). The tool page and the panel read the same settings
 * here, so that the same numbers give the same result in both places.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import type { CalculatorInput } from '@/lib/compound-interest';
import { COMPOUND_TOOL_DEFAULTS, type CompoundToolKey } from './constants';

export type PanelTool = 'goal-savings';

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
