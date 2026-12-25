'use client';
/**
 * Every story text of a timeline, read from its own catalogue by story id. Interface texts are shared by all
 * (`story-timeline`) and use literal ids.
 */
import { useMemo } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { TimelineDefinition, TimelineEvent } from '@/lib/timelines/types';

export interface TimelineStory extends TimelineEvent {
  title: string;
  lead: string;
  dateLabel: string;
  place: string;
  whatHappened: string;
  whyItMatters: string;
  limits: string;
  imageAlt: string;
  /** Only a real picture has one; a drawing carries the fixed "not a historical image" label. */
  caption: string | null;
  keywords: string;
  periodName: string;
  topicName: string;
  /** Short year for the ruler, for example "c. 1887 BCE". */
  yearLabel: string;
  /** Record type, plus "approximate date" where it applies. */
  status: string;
}

export function useTimelineText(timeline: TimelineDefinition) {
  const { namespace } = timeline;
  const intl = useTranslation();
  return useMemo(() => {
    const t = (id: string, values?: Record<string, string | number>) =>
      String(intl.formatMessage({ id }, values));
    const yearLabel = (e: TimelineEvent) => {
      const year = e.year < 0 ? t('story-timeline.ui.bceYear', { year: String(-e.year) }) : e.year;
      return e.approximate
        ? t('story-timeline.ui.approxYear', { year: String(year) })
        : String(year);
    };
    return {
      timeline,
      locale: intl.locale,
      numberLocale: t('story-timeline.formats.numberLocale'),
      t,
      formatDate: (iso: string) =>
        new Date(`${iso}T12:00:00Z`).toLocaleDateString(t('story-timeline.formats.dateLocale'), {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }),
      story: (e: TimelineEvent): TimelineStory => {
        const text = (field: string) => t(`${namespace}.stories.${e.id}.${field}`);
        const record =
          e.record === 'report' ? t('story-timeline.ui.report') : t('story-timeline.ui.historical');
        return {
          ...e,
          title: text('title'),
          lead: text('lead'),
          dateLabel: text('dateLabel'),
          place: text('place'),
          whatHappened: text('whatHappened'),
          whyItMatters: text('whyItMatters'),
          limits: text('limits'),
          imageAlt: text('imageAlt'),
          caption: e.image.kind === 'original' ? text('caption') : null,
          keywords: text('keywords'),
          periodName: t(`${namespace}.periods.${e.period}`),
          topicName: t(`${namespace}.topics.${e.topic}`),
          yearLabel: yearLabel(e),
          status: e.approximate ? `${record} · ${t('story-timeline.ui.approximate')}` : record,
        };
      },
    };
  }, [intl, timeline, namespace]);
}

export type TimelineText = ReturnType<typeof useTimelineText>;
