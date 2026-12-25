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
};
