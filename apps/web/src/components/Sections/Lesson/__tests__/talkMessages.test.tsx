/**
 * Every talk drawn with exactly the texts its page sends: one that is asked for and missing stops the test, as it would
 * stand on the page as a key (docs #415; the texts of an opened panel: `ToolPanel/__tests__`).
 *
 * @vitest-environment happy-dom
 */
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';

const { where } = vi.hoisted(() => ({ where: { locale: 'en' } }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { withTexts, words } from '@/components/Sections/ToolPanel/__tests__/panelSupport';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { LESSONS } from '@/lib/learn';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { LessonThreeBeat } from '../variants/LessonThreeBeat';

afterEach(cleanup);

describe.each(SUPPORTED_LOCALES)('the talks in %s', (locale) => {
  it.each(Object.values(LESSONS).map((lesson) => [lesson.id, lesson] as const))(
    'should have a text for everything it asks for: %s',
    async (_id, lesson) => {
      where.locale = locale;
      const texts = {
        ...(await loadPageNamespaces(locale, [
          'common',
          'learn',
          lesson.namespace,
          'landing-b2c',
          'share',
        ])),
        ...(await loadPanelMessages(locale, lesson.blocks.beat3Tool)),
      };
      const { container } = withTexts(locale, texts, <LessonThreeBeat lesson={lesson} />);
      expect(words(container).length).toBeGreaterThan(50);
      for (const text of words(container)) expect(text).not.toMatch(/^[a-z-]+(\.[\w-]+){2,}$/);
    }
  );
});
