/** The address of a page's share picture. Without a known language the picture speaks English. */
import type { SupportedLocale } from '@diboas/i18n/server';
import type { OGPageType } from './templates';

export const ogImagePath = (page: OGPageType, locale: SupportedLocale) =>
  `/api/og/${page}?locale=${locale}`;
