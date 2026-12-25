'use client';
/** "Explore all stories": search by words, filter by period and topic. The filters live in the timeline. */
import { useEffect, useRef, type RefObject } from 'react';
import { goldPeriods, goldTopics } from '@/lib/gold-history/data';
import type { GoldPeriod, GoldTopic } from '@/lib/gold-history/types';
import type { Search, SearchText } from '@/lib/btc-history/search';
import { GoldDialog } from './GoldDialog';
import { GoldPicture } from './GoldPicture';
import type { GoldStory, GoldText } from './useGoldText';
import styles from './GoldHistory.module.css';

export interface GoldFilters {
  query: string;
  period: GoldPeriod | '';
  topic: GoldTopic | '';
}
export const NO_FILTERS: GoldFilters = { query: '', period: '', topic: '' };

interface GoldArchiveDialogProps {
  stories: readonly GoldStory[];
  search: Search;
  searchTexts: ReadonlyMap<string, SearchText>;
  selected: string;
  filters: GoldFilters;
  scrollTop: RefObject<number>;
  text: GoldText;
  returnFocusTo: () => HTMLElement | null;
  onFilter: (filters: GoldFilters) => void;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function GoldArchiveDialog({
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
}: GoldArchiveDialogProps) {
  const { t } = text;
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
    <GoldDialog
      titleId="gold-archive-title"
      closeLabel={t('gold-history.ui.back')}
      bar={t('gold-history.page.title')}
      scrollRef={scroll}
      returnFocusTo={returnFocusTo}
      onClose={onClose}
    >
      <h2 id="gold-archive-title" className={styles.storyTitle}>
        {t('gold-history.ui.explore')}
      </h2>
      <div className={styles.filters}>
        <label className={styles.filterSearch}>
          <span>{t('gold-history.ui.search')}</span>
          <input
            type="search"
            value={filters.query}
            placeholder={t('gold-history.ui.searchPlaceholder')}
            onChange={(ev) => onFilter({ ...filters, query: ev.target.value })}
          />
        </label>
        <label>
          <span>{t('gold-history.ui.filterPeriod')}</span>
          <select
            className="select-base select-outline select-lg"
            value={filters.period}
            onChange={(ev) => onFilter({ ...filters, period: ev.target.value as GoldPeriod | '' })}
          >
            <option value="">{t('gold-history.ui.allPeriods')}</option>
            {goldPeriods.map((p) => (
              <option key={p} value={p}>
                {t(`gold-history.periods.${p}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t('gold-history.ui.filterTopic')}</span>
          <select
            className="select-base select-outline select-lg"
            value={filters.topic}
            onChange={(ev) => onFilter({ ...filters, topic: ev.target.value as GoldTopic | '' })}
          >
            <option value="">{t('gold-history.ui.allTopics')}</option>
            {goldTopics.map((x) => (
              <option key={x} value={x}>
                {t(`gold-history.topics.${x}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.resultLine}>
        <span role="status">{t('gold-history.ui.count', { count: found.length })}</span>
        <button type="button" className={styles.quietButton} onClick={() => onFilter(NO_FILTERS)}>
          {t('gold-history.ui.reset')}
        </button>
      </div>
      {found.length === 0 ? (
        <div className={styles.empty}>
          <h3>{t('gold-history.ui.empty')}</h3>
          <p>{t('gold-history.ui.emptyHint')}</p>
        </div>
      ) : (
        <>
          <p className={styles.note}>{t('gold-history.ui.archiveSelectionHint')}</p>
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
                    <GoldPicture story={s} sizes="96px" decorative />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowMeta}>
                      {s.dateLabel} · {s.topicName}
                    </span>
                    <span className={styles.rowTitle}>{s.title}</span>
                    <span className={styles.rowLead}>{s.lead}</span>
                    {s.image.kind === 'drawing' ? (
                      <span className={styles.rowMeta}>{t('gold-history.ui.illustration')}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </GoldDialog>
  );
}
