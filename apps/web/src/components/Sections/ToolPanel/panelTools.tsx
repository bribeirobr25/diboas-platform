import type { ComponentType } from 'react';
import type { SupportedLocale } from '@diboas/i18n/config';
import { compoundToolSettings, type PanelTool } from '@/lib/tools/panels';

export interface PanelToolProps {
  locale: SupportedLocale;
}

/** Fetched at the first opening. A plain `import()`: unlike `React.lazy`, it can be asked again after a failure. */
export const PANEL_TOOLS: Readonly<
  Record<PanelTool, () => Promise<ComponentType<PanelToolProps>>>
> = {
  'goal-savings': async () => {
    const { CompoundInterestCalculator } =
      await import('@/components/Sections/CompoundInterestCalculator');
    return function GoalSavingsPanel({ locale }) {
      return (
        <CompoundInterestCalculator
          {...compoundToolSettings('goal-savings', locale)}
          presentation="contextual"
          enableAnalytics={false}
        />
      );
    };
  },
};
