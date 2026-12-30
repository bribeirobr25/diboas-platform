/**
 * The Money Tools index names in its structured data exactly the tools a view shows (docs #491 SD-02), and every tool
 * page offers English as x-default (docs #501 P2).
 */
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { buildToolsIndexStructuredData } from '../structuredData';
import { toolMetadata } from '../metadata';
import { SHIPPED_TOOLS, TOOL_DESCRIPTORS } from '../index';
import { TOOL_SECTION_ORDER, visibleTools } from '../visibleTools';

describe('the tools a view shows', () => {
  it('should show every tool, section by section, on the overview and the calculators', () => {
    for (const view of ['overview', 'calculators'] as const) {
      const tools = visibleTools(SHIPPED_TOOLS, view, null);
      expect([...tools].sort()).toEqual([...SHIPPED_TOOLS].sort());
      const sections = tools.map((t) => TOOL_SECTION_ORDER.indexOf(TOOL_DESCRIPTORS[t].section));
      expect(sections).toEqual([...sections].sort((a, b) => a - b));
    }
  });

  it('should show only business tools under the business filter, and none among the free resources', () => {
    const business = visibleTools(SHIPPED_TOOLS, 'calculators', 'business');
    expect(business.length).toBeGreaterThan(0);
    for (const t of business) expect(TOOL_DESCRIPTORS[t].section).toBe('business');
    expect(visibleTools(SHIPPED_TOOLS, 'resources', null)).toEqual([]);
  });

  it('should list in the structured data exactly the tools shown, and nothing when none is', () => {
    const tools = visibleTools(SHIPPED_TOOLS, 'calculators', 'business');
    const list = buildToolsIndexStructuredData({
      locale: 'en',
      shippedTools: tools,
      toolNames: {},
    })!;
    expect(list.itemListElement.map((i: { url: string }) => i.url.split('/en')[1])).toEqual(
      tools.map((t) => `/tools/${TOOL_DESCRIPTORS[t].slug}`)
    );
    expect(
      buildToolsIndexStructuredData({
        locale: 'en',
        shippedTools: visibleTools(SHIPPED_TOOLS, 'resources', null),
        toolNames: {},
      })
    ).toBeNull();
  });
});

describe('x-default on every tool page', () => {
  it.each(SUPPORTED_LOCALES.map((l) => [l]))(
    'should point to the English page in %s',
    async (locale) => {
      for (const tool of SHIPPED_TOOLS) {
        const meta = await toolMetadata(tool)({ params: Promise.resolve({ locale }) } as never);
        const languages = meta.alternates?.languages as Record<string, string>;
        expect(languages['x-default'], tool).toMatch(
          new RegExp(`/en/tools/${TOOL_DESCRIPTORS[tool].slug}$`)
        );
        expect(Object.keys(languages).sort()).toEqual([...SUPPORTED_LOCALES, 'x-default'].sort());
      }
    }
  );
});
