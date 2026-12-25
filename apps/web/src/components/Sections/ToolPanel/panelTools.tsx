import type { ComponentType } from 'react';
import type { SupportedLocale } from '@diboas/i18n/config';
import { compoundToolSettings, type PanelTool } from '@/lib/tools/panels';

export interface PanelToolProps {
  locale: SupportedLocale;
}
type LoadPanelTool = () => Promise<ComponentType<PanelToolProps>>;

const compoundTool =
  (tool: 'compound-interest' | 'goal-savings'): LoadPanelTool =>
  async () => {
    const { CompoundInterestCalculator } =
      await import('@/components/Sections/CompoundInterestCalculator');
    return function CompoundToolPanel({ locale }) {
      return (
        <CompoundInterestCalculator
          {...compoundToolSettings(tool, locale)}
          presentation="contextual"
          enableAnalytics={false}
        />
      );
    };
  };

// From its own file: the tool page's calculator, with its sign-up form, stays out.
const moneyJobs: LoadPanelTool = async () => {
  const { MoneyJobsContextual } =
    await import('@/components/Sections/MoneyJobsCalculator/MoneyJobsContextual');
  return function MoneyJobsPanel() {
    return <MoneyJobsContextual />;
  };
};

/** Fetched at the first opening. A plain `import()`: unlike `React.lazy`, it can be asked again after a failure. */
export const PANEL_TOOLS: Readonly<Record<PanelTool, LoadPanelTool>> = {
  'compound-lesson': async () => {
    const { CompoundInterestCalculator } =
      await import('@/components/Sections/CompoundInterestCalculator');
    return function CompoundLessonPanel() {
      return <CompoundInterestCalculator enableAnalytics={false} />;
    };
  },
  'compound-interest': compoundTool('compound-interest'),
  'goal-savings': compoundTool('goal-savings'),
  'money-jobs': moneyJobs,
  'budget-example': moneyJobs,
  'currency-depreciation': async () =>
    (
      await import('@/components/Sections/CurrencyDepreciationCalculator/CurrencyDepreciationContextual')
    ).CurrencyDepreciationContextual,
  'asset-history': async () =>
    (await import('@/components/Sections/AssetHistoryCalculator/AssetHistoryContextual'))
      .AssetHistoryContextual,
};
