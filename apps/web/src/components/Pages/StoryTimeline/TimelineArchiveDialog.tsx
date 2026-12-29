'use client';
/** "Explore all stories": search by words, filter by period and topic. The filters live in the timeline. */
import { useEffect, useRef, type RefObject } from 'react';
import type { Search, SearchText } from '@/lib/btc-history/search';
import { TimelineDialog } from './TimelineDialog';
import { TimelinePicture } from './TimelinePicture';
import type { TimelineStory, TimelineText } from './useTimelineText';
import styles from './StoryTimeline.module.css';

export interface TimelineFilters {
  query: string;
  /** Empty means all. */
  period: string;
  topic: string;
}
export const NO_FILTERS: TimelineFilters = { query: '', period: '', topic: '' };

interface TimelineArchiveDialogProps {
  stories: readonly TimelineStory[];
  search: Search;
  searchTexts: ReadonlyMap<string, SearchText>;
  selected: string;
  filters: TimelineFilters;
  scrollTop: RefObject<number>;
  text: TimelineText;
  returnFocusTo: () => HTMLElement | null;
  onFilter: (filters: TimelineFilters) => void;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function TimelineArchiveDialog({
  stories,
  search,
  searchTexts,
  selected,
  filters,
  scrollTop,
  text,
  returnFocusTo,
  onFilter,
  onClose,
  onSelect,
}: TimelineArchiveDialogProps) {
  const { t, timeline } = text;
  const { namespace } = timeline;
  const scroll = useRef<HTMLDivElement>(null);
  // Reopened where the reader left it.
  useEffect(() => {
    const el = scroll.current;
    const position = scrollTop as { current: number };
    if (!el) return;
    el.scrollTop = position.current;
    const save = () => {
      position.current = el.scrollTop;
    };
    el.addEventListener('scroll', save, { passive: true });
    return () => el.removeEventListener('scroll', save);
  }, [scrollTop]);

  const match = search.matcher(filters.query);
  const found = stories.filter(
    (s) =>
      (filters.period === '' || s.period === filters.period) &&
      (filters.topic === '' || s.topic === filters.topic) &&
      match(searchTexts.get(s.id) as SearchText)
  );

  return (
    <TimelineDialog
      timeline={timeline}
      titleId="timeline-archive-title"
      closeLabel={t('story-timeline.ui.back')}
      bar={t(`${namespace}.page.title`)}
      scrollRef={scroll}
      returnFocusTo={returnFocusTo}
      onClose={onClose}
    >
      <h2 id="timeline-archive-title" className={styles.storyTitle}>
        {t('story-timeline.ui.explore')}
      </h2>
      <div className={styles.filters}>
        <label className={styles.filterSearch}>
          <span>{t('story-timeline.ui.search')}</span>
          <input
            type="search"
            value={filters.query}
            placeholder={t('story-timeline.ui.searchPlaceholder')}
            onChange={(ev) => onFilter({ ...filters, query: ev.target.value })}
          />
        </label>
        <label>
          <span>{t('story-timeline.ui.filterPeriod')}</span>
          <select
            className="select-base select-outline select-lg"
            value={filters.period}
            onChange={(ev) => onFilter({ ...filters, period: ev.target.value })}
          >
            <option value="">{t('story-timeline.ui.allPeriods')}</option>
            {timeline.periods.map((p) => (
              <option key={p} value={p}>
                {t(`${namespace}.periods.${p}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t('story-timeline.ui.filterTopic')}</span>
          <select
            className="select-base select-outline select-lg"
            value={filters.topic}
            onChange={(ev) => onFilter({ ...filters, topic: ev.target.value })}
          >
            <option value="">{t('story-timeline.ui.allTopics')}</option>
            {timeline.topics.map((x) => (
              <option key={x} value={x}>
                {t(`${namespace}.topics.${x}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.resultLine}>
        <span role="status">{t('story-timeline.ui.count', { count: found.length })}</span>
        <button type="button" className={styles.quietButton} onClick={() => onFilter(NO_FILTERS)}>
          {t('story-timeline.ui.reset')}
        </button>
      </div>
      {found.length === 0 ? (
        <div className={styles.empty}>
          <h3>{t('story-timeline.ui.empty')}</h3>
          <p>{t('story-timeline.ui.emptyHint')}</p>
        </div>
      ) : (
        <>
          <p className={styles.note}>{t('story-timeline.ui.archiveSelectionHint')}</p>
          <ul className={styles.rows}>
            {found.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={styles.row}
                  data-id={s.id}
                  aria-current={s.id === selected ? 'true' : undefined}
                  onClick={() => onSelect(s.id)}
                >
                  <span className={styles.thumb}>
                    <TimelinePicture story={s} sizes="96px" decorative />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowMeta}>
                      {s.dateLabel} · {s.topicName}
                    </span>
                    <span className={styles.rowTitle}>{s.title}</span>
                    <span className={styles.rowLead}>{s.lead}</span>
                    {s.image.kind === 'drawing' ? (
                      <span className={styles.rowMeta}>{t('story-timeline.ui.illustration')}</span>
                    ) : s.image.kind === 'illustration' ? (
                      <span className={styles.rowMeta}>{t('story-timeline.ui.aiGenerated')}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* The archive ends as every story does, whatever the filters find (plan L24, docs #456 LUX-06). */}
      <p className={styles.sideNote}>
        {t('story-timeline.ui.disclaimer')}{' '}
        {t('story-timeline.ui.reviewed', { date: text.formatDate(timeline.reviewedAt) })}
      </p>
    </TimelineDialog>
  );
}
