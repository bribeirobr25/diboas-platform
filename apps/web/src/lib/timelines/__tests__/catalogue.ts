/** A timeline's texts and pictures as the tests read them: from the files, not through the page. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { TimelineEvent } from '../types';

export const WEB = path.resolve(__dirname, '../../../..');
export type Texts = Record<string, string>;
export interface Catalogue {
  page: Texts;
  periods: Texts;
  periodsShort: Texts;
  topics: Texts;
  glossary: Texts;
  stories: Record<string, Texts>;
}
export const catalogue = (namespace: string, locale: string): Catalogue =>
  JSON.parse(
    readFileSync(
      path.resolve(WEB, `../../packages/i18n/translations/${locale}/${namespace}.json`),
      'utf8'
    )
  );
/** The texts of a story; an authentic picture adds its caption. */
export const FIELDS = [
  'title',
  'lead',
  'dateLabel',
  'place',
  'whatHappened',
  'whyItMatters',
  'limits',
  'imageAlt',
  'keywords',
];
export const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings);
export const pictureFile = ({ image }: TimelineEvent) => path.join(WEB, 'public', image.file);
