'use client';
/** Every story text of the page, read from the `gold-history` catalogue by story id. Interface texts use literal ids. */
import { useMemo } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { GoldEvent } from '@/lib/gold-history/types';

export interface GoldStory extends GoldEvent {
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

export function useGoldText() {
  const intl = useTranslation();
  return useMemo(() => {
    const t = (id: string, values?: Record<string, string | number>) =>
      String(intl.formatMessage({ id }, values));
    const yearLabel = (e: GoldEvent) => {
      const year = e.year < 0 ? t('gold-history.ui.bceYear', { year: String(-e.year) }) : e.year;
      return e.approximate ? t('gold-history.ui.approxYear', { year: String(year) }) : String(year);
    };
    return {
      locale: intl.locale,
      numberLocale: t('gold-history.formats.numberLocale'),
      t,
      formatDate: (iso: string) =>
        new Date(`${iso}T12:00:00Z`).toLocaleDateString(t('gold-history.formats.dateLocale'), {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }),
      story: (e: GoldEvent): GoldStory => {
        const text = (field: string) => t(`gold-history.stories.${e.id}.${field}`);
        const record =
          e.record === 'report' ? t('gold-history.ui.report') : t('gold-history.ui.historical');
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
          periodName: t(`gold-history.periods.${e.period}`),
          topicName: t(`gold-history.topics.${e.topic}`),
          yearLabel: yearLabel(e),
          status: e.approximate ? `${record} · ${t('gold-history.ui.approximate')}` : record,
        };
      },
    };
  }, [intl]);
}

export type GoldText = ReturnType<typeof useGoldText>;
