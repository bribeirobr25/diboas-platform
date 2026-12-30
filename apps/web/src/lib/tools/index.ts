/**
 * Tools domain barrel.
 */

export type {
  AssetHistoryAssetKey,
  AssetHistoryDefaults,
  AssetHistoryMode,
  AssetHistoryStartYear,
  CardFeesDefaults,
  CompoundToolDefaults,
  CurrencyDepreciationDefaults,
  EmergencyFundDefaults,
  IdleCashDefaults,
  InflationImpactDefaults,
  TimeToTargetDefaults,
  ToolDescriptor,
  ToolKey,
  ToolSectionKey,
} from './types';

export {
  ASSET_HISTORY_DEFAULTS,
  CARD_FEES_DEFAULTS,
  COMPOUND_TOOL_DEFAULTS,
  CURRENCY_DEPRECIATION_DEFAULTS,
  EMERGENCY_FUND_DEFAULTS,
  IDLE_CASH_DEFAULTS,
  INFLATION_IMPACT_DEFAULTS,
  MONEY_JOBS_DEFAULTS,
  SHIPPED_TOOLS,
  TIME_TO_TARGET_DEFAULTS,
  TOOL_DESCRIPTORS,
} from './constants';

export { buildToolStructuredData, buildToolsIndexStructuredData } from './structuredData';

export {
  exceedsSoftMaxWarning,
  CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS,
  CURRENCY_DEPRECIATION_AMOUNT_BOUNDS,
  CURRENCY_DEPRECIATION_YEARS_BOUNDS,
  EMERGENCY_FUND_TARGET_MULTIPLIER_BOUNDS,
  IDLE_CASH_BANK_YIELD_PCT_BOUNDS,
  IDLE_CASH_YEARS_BOUNDS,
  INFLATION_IMPACT_YEARS_BOUNDS,
  MONEY_JOBS_INCOME_BOUNDS,
  MONEY_JOBS_ESSENTIALS_BOUNDS,
  MONEY_JOBS_SAVINGS_BOUNDS,
  MONEY_JOBS_REVENUE_BOUNDS,
  MONEY_JOBS_BURN_BOUNDS,
  MONEY_JOBS_CASH_BOUNDS,
  type NumberInputBounds,
  type SoftMaxWarning,
} from './clampInput';
export { parseAmountInput } from './amountInput';
export { TOOL_SECTION_ORDER, visibleTools } from './visibleTools';
export { toolNeighbours } from './neighbours';
