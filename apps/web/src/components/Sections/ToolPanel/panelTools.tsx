import type { ComponentType } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { SupportedLocale } from '@diboas/i18n/config';
import { INFLATION_IMPACT_DEFAULTS } from '@/lib/tools/constants';
import { compoundToolSettings, type PanelTool } from '@/lib/tools/panels';
import styles from './ToolPanel.module.css';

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
  'inflation-impact': async () => {
    const { InflationImpactCalculator } =
      await import('@/components/Sections/InflationImpactCalculator');
    return function InflationImpactPanel() {
      const intl = useTranslation();
      return (
        <>
          {/* It starts with the country of the page's language, which is not always the reader's. */}
          <p className={styles.note}>
            {intl.formatMessage({ id: 'tools-shared.contextual.followsChoice' })}
          </p>
          <InflationImpactCalculator
            presentation="contextual"
            initialYears={INFLATION_IMPACT_DEFAULTS.years}
          />
        </>
      );
    };
  },
  'asset-history': async () =>
    (await import('@/components/Sections/AssetHistoryCalculator/AssetHistoryContextual'))
      .AssetHistoryContextual,
  // Calculator 12 in talk D (plan L29 B3): the same renderer and engine as its page, without analytics, and with its
  // own disclaimer, which on the page stands outside the calculator.
  'payment-paths': async () => {
    const { PaymentPathsCalculator } = await import('@/components/Sections/PaymentPathsCalculator');
    return function PaymentPathsPanel() {
      const intl = useTranslation();
      return (
        <>
          <PaymentPathsCalculator enableAnalytics={false} />
          <p className={styles.note}>
            {intl.formatMessage({ id: 'tools-payment-paths.disclaimer' })}
          </p>
        </>
      );
    };
  },
};
