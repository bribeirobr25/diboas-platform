/** Where a calculator opens on the page (gate TOOL-PANEL-1, docs #415). The words: `panelWords.test.tsx`. */
import { describe, expect, it } from 'vitest';
import { LESSONS } from '@/lib/learn';
import { STORIES, storyTool } from '@/lib/stories/registry';
import type { Story, StoryTool } from '@/lib/stories/types';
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
      // The extra talks (docs #465): A Money Jobs, B goal savings.
      'where-saving-can-come-from': 'money-jobs',
      'saving-at-your-pace': 'goal-savings',
      // C and D (docs #482, plan L30): C links to the live Emergency Fund page (no panel); D opens calculator 12
      // (plan L29 B3, once its page was live).
      'received-money': { link: 'emergency-fund' },
      'money-paths': 'payment-paths',
    });
  });

  it('should open the approved one in five stories, saying what it does not calculate, and never two on a page', () => {
    const inStories: Record<string, StoryTool> = {
      'franklin-compound-interest': { tool: 'compound-interest' },
      'growth-is-not-a-straight-line': { tool: 'asset-history' },
      'monetary-reforms': { tool: 'inflation-impact', notCalculated: 'cases' },
      'germany-hyperinflation-1923': { tool: 'inflation-impact', notCalculated: 1923 },
      'hyperinflation-history': { tool: 'inflation-impact', notCalculated: 'cases' },
    };
    for (const story of Object.values<Story>(STORIES)) {
      const tools = story.blocks.filter((block) => block.kind === 'nextStep' && block.tool);
      expect(tools.length, story.id).toBeLessThanOrEqual(1);
      const { tool, notCalculated } = storyTool(story) ?? {};
      const expected: Partial<StoryTool> = inStories[story.id] ?? {};
      expect([tool, notCalculated], story.id).toEqual([expected.tool, expected.notCalculated]);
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
      ['inflation-impact', '/tools/inflation-impact'],
      ['asset-history', '/tools/asset-history'],
      ['payment-paths', '/tools/payment-paths'],
    ]);
  });

  it('should bring market data only to the calculators that read it', () => {
    const asks = Object.entries(PANELS).filter(([, { needsMarketData }]) => needsMarketData);
    expect(asks.map(([name]) => name)).toEqual([
      'compound-lesson',
      'compound-interest',
      'goal-savings',
      'currency-depreciation',
      'inflation-impact',
    ]);
  });
});

describe('the browser gate TOOL-PANEL-1 (B3 audit: talk D was missing from it)', () => {
  it('should list every talk that opens a panel, with the tool page behind it', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const spec = readFileSync(
      join(__dirname, '../../../../../../tests/e2e/toolPanels.spec.ts'),
      'utf8'
    );
    for (const lesson of Object.values(LESSONS)) {
      const tool = lesson.blocks.beat3Tool;
      if (typeof tool !== 'string' || tool === 'none') continue;
      expect(spec, lesson.id).toContain(`['/learn/${lesson.slug}', '${PANELS[tool].href}']`);
    }
  });
});
