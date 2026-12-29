/**
 * The words on a page's share picture: its own share title in the reader's language, without what only a browser tab or
 * a search result needs (the brand behind a "|", the explanation behind a calculator's name).
 */
import type { SupportedLocale } from '@diboas/i18n/server';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { PAGE_PICTURES, type OGPageType } from './templates';

const BRAND = 'diBoaS';

export async function getPictureTitle(page: OGPageType, locale: SupportedLocale): Promise<string> {
  const source = PAGE_PICTURES[page].title;
  if (!source) return BRAND;

  const [namespace, key] = source;
  const messages = await loadPageNamespaces(locale, [namespace]);
  const [title = BRAND] = (messages[`${namespace}.${key}`] ?? BRAND).split(' | ');

  if (page.startsWith('tools-')) return title.split(':')[0]!;
  if (page.startsWith('market-')) return `Adelaide Market: ${title}`;
  return title;
}
