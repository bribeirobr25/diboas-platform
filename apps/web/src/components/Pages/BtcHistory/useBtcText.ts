'use client';
/**
 * Every text the page shows, read from the three btc-history catalogues through react-intl (plan P18, D-A4). This
 * replaces btc-history's `t()`, `label()`, `storyText()` and `imageText()`; the keys come from `lib/btc-history/keys`
 * so the reachability test (D-A4b) sees every read.
 */
import { useMemo } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import {
  IMAGE_FIELDS,
  headingKey,
  imageKey,
  imageLabelKey,
  pathNameKey,
  pathQuestionKey,
  sectionKey,
  storyKey,
  topicKey,
  uiKey,
  type ImageField,
} from '@/lib/btc-history/keys';
import { UNDATED_KEY, isUndated, statusKey } from '@/lib/btc-history/status';
import type { ImageRecord, RecordKind, TimelineEvent } from '@/lib/btc-history/types';

type Values = Record<string, string | number>;

export interface StoryView {
  id: string;
  kind: RecordKind;
  year: string;
  art: number;
  theme: string;
  developing: boolean;
  sources: string[];
  title: string;
  summary: string;
  lead: string;
  date: string;
  assumption: string;
  keywords: string;
  topicKey: string;
  topic: string;
  yearText: string;
  /** [heading, body] in the story's order. */
  sections: [string, string][];
}

export type ImageText = Partial<Record<ImageField, string>>;

export function useBtcText() {
  const intl = useTranslation();
  return useMemo(() => {
    const msg = (id: string, values?: Values) => String(intl.formatMessage({ id }, values));
    const t = (key: string, values?: Values) => msg(uiKey(key), values);
    const optional = (id: string) => (intl.messages[id] === undefined ? undefined : msg(id));
    const numberLocale = t('formats.numberLocale');
    const dateLocale = t('formats.dateLocale');
    const yearLabel = (year: string) => (isUndated(year) ? msg(UNDATED_KEY) : year);
    return {
      locale: intl.locale,
      numberLocale,
      t,
      yearLabel,
      status: (e: Pick<TimelineEvent, 'kind' | 'developing'>) => msg(statusKey(e)),
      formatNumber: (n: number, options?: Intl.NumberFormatOptions) =>
        n.toLocaleString(numberLocale, options),
      formatDate: (iso: string) =>
        new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }),
      image: (art: number): ImageText =>
        Object.fromEntries(
          IMAGE_FIELDS.map((f) => [f, optional(imageKey(art, f))]).filter(
            ([, v]) => v !== undefined
          )
        ),
      /** The label under an image: its registry label, or "AI illustration" for the two pilot images. */
      imageLabel: (image: ImageRecord, fallbackKey: string) =>
        image.registry === 'pilot' ? t(fallbackKey) : msg(imageLabelKey(image.labelKey)),
      path: (id: string) => ({ name: msg(pathNameKey(id)), question: msg(pathQuestionKey(id)) }),
      story: (e: TimelineEvent): StoryView => ({
        id: e.id,
        kind: e.kind,
        year: e.year,
        art: e.art,
        theme: e.theme,
        developing: e.developing,
        sources: e.sources,
        title: msg(storyKey(e.id, 'title')),
        summary: msg(storyKey(e.id, 'summary')),
        lead: msg(storyKey(e.id, 'lead')),
        date: msg(storyKey(e.id, 'date')),
        assumption: e.hasAssumption ? msg(storyKey(e.id, 'assumption')) : '',
        keywords: msg(storyKey(e.id, 'keywords')),
        topicKey: e.topicKey,
        topic: msg(topicKey(e.topicKey)),
        yearText: yearLabel(e.year),
        sections: e.sectionKeys.map((k) => [msg(headingKey(k)), msg(sectionKey(e.id, k))]),
      }),
    };
  }, [intl]);
}

export type BtcText = ReturnType<typeof useBtcText>;
