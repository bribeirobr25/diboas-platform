'use client';
/** "Explore all stories": every record, searchable and filterable by reading path, record type, year and theme. */
import { useEffect, useMemo, useRef } from 'react';
import { ArrowUpRight, BookOpen, Search, X } from '@/components/UI/LucideIcon';
import { historical, milestones, proposals, timeline, years } from '@/lib/btc-history/data';
import type { Search as BtcSearch, SearchText } from '@/lib/btc-history/search';
import { TimelineImage } from './TimelineImage';
import { onBackdrop } from './dom';
import { useModalDialog } from './useModalDialog';
import type { ArchiveFilters, KindFilter } from './useArchiveFilters';
import type { BtcText, StoryView } from './useBtcText';

interface ArchiveDialogProps {
  stories: readonly StoryView[];
  search: BtcSearch;
  searchTexts: ReadonlyMap<string, SearchText>;
  selected: string;
  reviewed: string;
  filters: ArchiveFilters;
  text: BtcText;
  onClose: () => void;
  onSelect: (story: StoryView) => void;
}

export function ArchiveDialog(props: ArchiveDialogProps) {
  const { stories, search, searchTexts, selected, reviewed, filters, text, onClose, onSelect } =
    props;
  const ref = useRef<HTMLDialogElement>(null);
  useModalDialog(ref);
  const {
    query,
    setQuery,
    year,
    setYear,
    topic,
    setTopic,
    pathId,
    setPathId,
    kind,
    setKind,
    scrollTopRef,
  } = filters;
  const { t, yearLabel } = text;
  // Until the saved position is restored, scroll events come from the browser (WebKit scrolls a new modal to its
  // focused close button), not from the reader, so they are not saved.
  const restored = useRef(false);
  const save = () => {
    if (ref.current && restored.current) scrollTopRef.current = ref.current.scrollTop;
  };
  const close = () => {
    save();
    onClose();
  };

  useEffect(() => {
    const el = ref.current;
    const top = scrollTopRef.current;
    if (!el || !top) {
      restored.current = true;
      return;
    }
    el.scrollTop = top;
    // Restore once more on the next frame, then move focus into the list: the current story's row if fully visible,
    // otherwise the first fully visible row, otherwise (at high zoom) the row showing the most of itself.
    const frame = requestAnimationFrame(() => {
      el.scrollTop = top;
      restored.current = true;
      const box = el.getBoundingClientRect();
      const shown = (n: Element) => {
        const r = n.getBoundingClientRect();
        return Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
      };
      const inView = (n: Element) => {
        const r = n.getBoundingClientRect();
        return r.top >= box.top && r.bottom <= box.bottom;
      };
      const closeButton = el.querySelector('.archive-close');
      if (closeButton && inView(closeButton)) return;
      const rows = [...el.querySelectorAll<HTMLElement>('.archive-row')];
      (
        rows.find((r) => r.getAttribute('aria-current') === 'true' && inView(r)) ??
        rows.find(inView) ??
        rows.reduce<HTMLElement | null>(
          (best, r) => (!best || shown(r) > shown(best) ? r : best),
          null
        )
      )?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollTopRef]);

  const topics = useMemo(
    () =>
      [...new Map(stories.map((s) => [s.topicKey, s.topic])).entries()]
        .map(([key, name]) => ({ key, name }))
        .sort((a, b) => a.name.localeCompare(b.name, text.numberLocale)),
    [stories, text.numberLocale]
  );
  const paths = timeline.paths;
  const activePath = paths.find((p) => p.id === pathId);
  const match = search.matcher(query);
  const found = stories.filter(
    (s) =>
      (kind === 'all' || s.kind === kind) &&
      (!activePath || activePath.members.includes(s.id)) &&
      (year === '' || s.year === year) &&
      (topic === '' || s.topicKey === topic) &&
      match(searchTexts.get(s.id) as SearchText)
  );
  const kinds: [KindFilter, string][] = [
    ['all', t('archive.allRecords')],
    ['history', t('archive.history')],
    ['milestone', t('archive.milestones')],
    ['proposal', t('archive.proposals')],
  ];

  return (
    <dialog
      ref={ref}
      className="overview-dialog archive-dialog"
      aria-labelledby="archive-title"
      onScroll={save}
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
      onClose={() => {
        if (ref.current?.isConnected) close();
      }}
      onClick={(ev) => {
        if (onBackdrop(ev)) close();
      }}
    >
      <div className="overview-heading">
        <div>
          <span className="eyebrow">{t('archive.eyebrow')}</span>
          <h2 id="archive-title">{t('archive.title')}</h2>
        </div>
        <button className="archive-close" autoFocus aria-label={t('archive.close')} onClick={close}>
          <X size={22} />
        </button>
      </div>
      <p>
        {t('archive.intro', {
          historical: historical.length,
          milestones: milestones.length,
          proposals: proposals.length,
        })}
      </p>
      <div className="reading-paths">
        <span>{t('archive.paths', { count: paths.length })}</span>
        <div>
          {paths.map((p) => (
            <button
              key={p.id}
              aria-pressed={pathId === p.id}
              onClick={() => {
                filters.reset();
                setPathId(pathId === p.id ? '' : p.id);
              }}
            >
              {text.path(p.id).name}
            </button>
          ))}
        </div>
        {activePath ? <p>{text.path(activePath.id).question}</p> : null}
      </div>
      <div className="kind-filters" role="group" aria-label={t('archive.recordType')}>
        {kinds.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={kind === value}
            onClick={() => {
              setKind(value);
              setYear('');
              setPathId('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="archive-filters">
        <label className="archive-search">
          <span className="sr-only">{t('archive.searchLabel')}</span>
          <Search size={18} />
          <input
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder={t('archive.searchPlaceholder')}
          />
        </label>
        <label>
          <span>{t('archive.year')}</span>
          <select
            className="select-base"
            aria-label={t('archive.yearLabel')}
            value={year}
            onChange={(ev) => setYear(ev.target.value)}
          >
            <option value="">{t('archive.allYears')}</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {yearLabel(y)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t('archive.theme')}</span>
          <select
            className="select-base"
            aria-label={t('archive.themeLabel')}
            value={topic}
            onChange={(ev) => setTopic(ev.target.value)}
          >
            <option value="">{t('archive.allThemes')}</option>
            {topics.map((x) => (
              <option key={x.key} value={x.key}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="archive-result-line">
        <span role="status">{t('archive.count', { count: found.length })}</span>
        <button onClick={filters.reset}>{t('archive.reset')}</button>
      </div>
      <div className="archive-results">
        {found.length === 0 ? (
          <div className="archive-empty">
            <BookOpen />
            <h3>{t('archive.emptyTitle')}</h3>
            <p>{t('archive.emptyHint')}</p>
          </div>
        ) : (
          found.map((s) => (
            <button
              className="archive-row"
              data-id={s.id}
              key={s.id}
              aria-current={s.id === selected ? 'true' : undefined}
              onClick={() => {
                save();
                onSelect(s);
              }}
            >
              <div className="archive-thumbnail" aria-hidden="true">
                <TimelineImage art={s.art} context="archive" text={text.image(s.art)} />
              </div>
              <div>
                <span>
                  {s.date} · {text.status(s)} · {s.topic}
                </span>
                {/* a <span>, not an <h3>: a heading is not phrasing content inside a <button> (plan P18, D-A16) */}
                <span className="archive-row-title">{s.title}</span>
                <p>{s.summary}</p>
              </div>
              <ArrowUpRight size={18} />
            </button>
          ))
        )}
      </div>
      <p className="archive-end">{t('archive.end', { date: reviewed })}</p>
    </dialog>
  );
}
