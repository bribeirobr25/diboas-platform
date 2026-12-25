/** Where a calculator opens on the page (gate TOOL-PANEL-1, docs #415). The words: `panelWords.test.tsx`. */
import { describe, expect, it } from 'vitest';
import { LESSONS } from '@/lib/learn';
import { STORIES, storyTool } from '@/lib/stories/registry';
import type { Story } from '@/lib/stories/types';
import { PANELS } from '../panels';

describe('calculators inside talks and stories', () => {
  it('should open the approved one in each talk', () => {
    const inTalks = Object.values(LESSONS).map(({ id, blocks: { beat3Tool } }) => [
      id,
      beat3Tool.kind === 'toolPanel' ? beat3Tool.tool : beat3Tool.href,
    ]);
    expect(Object.fromEntries(inTalks)).toEqual({
      'compound-interest': 'compound-lesson',
      'money-objective': 'goal-savings',
      'pay-yourself-first': '/tools/money-jobs',
      'ten-percent': 'compound-interest',
      'seventy-percent': '/tools/money-jobs',
      'clearing-debt': '/tools/money-jobs',
      'putting-it-together': '/tools/money-jobs',
    });
  });

  it('should open one in Franklin’s story only, and never two on a page', () => {
    for (const story of Object.values<Story>(STORIES)) {
      const tools = story.blocks.filter((block) => block.kind === 'nextStep' && block.tool);
      expect(tools.length, story.id).toBeLessThanOrEqual(1);
      expect(storyTool(story), story.id).toBe(
        story.id === 'franklin-compound-interest' ? 'compound-interest' : undefined
      );
    }
  });

  it('should lead every panel to its complete tool', () => {
    expect(Object.entries(PANELS).map(([tool, { href }]) => [tool, href])).toEqual([
      ['compound-lesson', '/tools/compound-interest'],
      ['compound-interest', '/tools/compound-interest'],
      ['goal-savings', '/tools/goal-savings'],
    ]);
  });
});
