import type { PanelTool } from '@/lib/tools/panels';
import type { TimelineDefinition, TimelineTool } from './types';

/** The calculator that opens in a story with this tool. */
export const TIMELINE_PANELS: Readonly<Record<TimelineTool, PanelTool>> = {
  currency: 'currency-depreciation',
  inflation: 'inflation-impact',
};

/** Every calculator the stories of a timeline open: its page brings their words along. */
export const timelinePanels = ({ events }: TimelineDefinition): PanelTool[] => [
  ...new Set(events.flatMap(({ tool }) => (tool ? TIMELINE_PANELS[tool] : []))),
];
