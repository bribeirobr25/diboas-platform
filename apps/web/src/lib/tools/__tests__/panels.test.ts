/** Where a calculator opens on the page (gate TOOL-PANEL-1, docs #415). The words: `panelWords.test.tsx`. */
import { describe, expect, it } from 'vitest';
import { LESSONS } from '@/lib/learn';
import { STORIES, storyTool } from '@/lib/stories/registry';
import type { Story } from '@/lib/stories/types';
import { PANELS } from '../panels';

describe('calculators inside talks and stories', () => {
  it('should open the approved one in each talk', () => {
    const inTalks = Object.values(LESSONS).map(({ id, blocks }) => [id, blocks.beat3Tool]);
    expect(Object.fromEntries(inTalks)).toEqual({
      'compound-interest': 'compound-lesson',
      'money-objective': 'goal-savings',
      'pay-yourself-first': 'money-jobs',
      'ten-percent': 'compound-interest',
      'seventy-percent': 'money-jobs',
      'clearing-debt': 'budget-example',
      'putting-it-together': 'money-jobs',
    });
  });

  it('should open the approved one in two stories, and never two on a page', () => {
    const inStories: Record<string, string> = {
      'franklin-compound-interest': 'compound-interest',
      'growth-is-not-a-straight-line': 'asset-history',
    };
    for (const story of Object.values<Story>(STORIES)) {
      const tools = story.blocks.filter((block) => block.kind === 'nextStep' && block.tool);
      expect(tools.length, story.id).toBeLessThanOrEqual(1);
      expect(storyTool(story), story.id).toBe(inStories[story.id]);
    }
  });

  it('should lead every panel to its complete tool', () => {
    expect(Object.entries(PANELS).map(([tool, { href }]) => [tool, href])).toEqual([
      ['compound-lesson', '/tools/compound-interest'],
      ['compound-interest', '/tools/compound-interest'],
      ['goal-savings', '/tools/goal-savings'],
      ['money-jobs', '/tools/money-jobs'],
      ['budget-example', '/tools/money-jobs'],
      ['currency-depreciation', '/tools/currency-depreciation'],
      ['asset-history', '/tools/asset-history'],
    ]);
  });

  it('should bring market data only to the calculators that read it', () => {
    const asks = Object.entries(PANELS).filter(([, { needsMarketData }]) => needsMarketData);
    expect(asks.map(([name]) => name)).toEqual([
      'compound-lesson',
      'compound-interest',
      'goal-savings',
      'currency-depreciation',
    ]);
  });
});
