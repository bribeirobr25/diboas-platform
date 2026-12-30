/**
 * The tools a view of the Money Tools index shows, in the order it shows them (docs #491 SD-02): the page and its
 * structured data read this one list, so the `ItemList` can never name a tool the reader does not see.
 */
import { TOOL_DESCRIPTORS } from './constants';
import type { ToolKey, ToolSectionKey } from './types';

/** The sections of the index, top to bottom. */
export const TOOL_SECTION_ORDER: ReadonlyArray<ToolSectionKey> = [
  'start',
  'grow',
  'protect',
  'target',
  'business',
];

export function visibleTools(
  shippedTools: ReadonlyArray<ToolKey>,
  view: 'overview' | 'calculators' | 'resources',
  audienceFilter: 'business' | null
): ToolKey[] {
  // The free resources view shows no calculator.
  if (view === 'resources') return [];
  return TOOL_SECTION_ORDER.filter(
    (section) => audienceFilter !== 'business' || section === 'business'
  ).flatMap((section) => shippedTools.filter((key) => TOOL_DESCRIPTORS[key].section === section));
}
