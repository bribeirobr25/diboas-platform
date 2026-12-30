/**
 * The Beat-3 tool slot of a talk (plan L30, docs #482): a panel that opens in place, a quiet link to a live tool page,
 * or nothing yet. One place decides which, so the page and the template cannot disagree.
 */
import type { PanelTool } from '@/lib/tools/panels';
import type { ToolKey } from '@/lib/tools/types';
import type { Beat3Tool, LessonMetadata } from './types';

/** The panel this talk opens in place, or null when its tool is a link or not live yet. */
export function beat3Panel(lesson: Pick<LessonMetadata, 'blocks'>): PanelTool | null {
  const tool: Beat3Tool = lesson.blocks.beat3Tool;
  return typeof tool === 'string' && tool !== 'none' ? tool : null;
}

/** The live tool page this talk links to instead of a panel, or null. */
export function beat3LinkTool(lesson: Pick<LessonMetadata, 'blocks'>): ToolKey | null {
  const tool: Beat3Tool = lesson.blocks.beat3Tool;
  return typeof tool === 'object' ? tool.link : null;
}

/** Whether the talk offers any tool at Beat 3; without one it shows `beat3.introNoTool`. */
export function hasBeat3Tool(lesson: Pick<LessonMetadata, 'blocks'>): boolean {
  return lesson.blocks.beat3Tool !== 'none';
}
