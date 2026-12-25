import type { SupportedLocale } from '@diboas/i18n/server';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { PANELS, type PanelTool } from './panels';

/** The words of one panel in one language, for its page to send to the browser. */
export async function loadPanelMessages(
  locale: SupportedLocale,
  tool: PanelTool
): Promise<Record<string, string>> {
  const { texts } = PANELS[tool];
  const messages = await loadPageNamespaces(locale, [
    ...new Set(texts.map((block) => block.split('.')[0])),
  ]);
  return Object.fromEntries(
    Object.entries(messages).filter(([id]) =>
      texts.some((block) => id === block || id.startsWith(`${block}.`))
    )
  );
}
