'use client';
/**
 * "Gold: the story of a metal people value" (docs #392): 22 short stories on one timeline, with the reading journey of
 * the Bitcoin timeline. The parts of that page that know nothing about Bitcoin are used as they are: selection and
 * browser history (`useTimelineHistory`), links and search (`lib/btc-history`). They find this page through `#history`,
 * `.cinema-object.is-current` (the current story's button) and `.cinema-navigation`, so those names are plain classes
 * here, not styles; goldHistoryPage.test.tsx fails if either side drops one.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, LucideIcon } from '@/components/UI/LucideIcon';
import type { MoveSource } from '@/lib/btc-history/navigation';
import { createSearch, numberMarks } from '@/lib/btc-history/search';
import {
  firstOfPeriod,
  goldEventIds,
  goldEvents,
  goldPeriods,
  goldReviewedAt,
} from '@/lib/gold-history/data';
import { currentStoryButton, HISTORY_ID } from '../BtcHistory/dom';
import { useTimelineHistory } from '../BtcHistory/useTimelineHistory';
import { GoldArchiveDialog, NO_FILTERS, type GoldFilters } from './GoldArchiveDialog';
import { GoldPicture } from './GoldPicture';
import { GoldRuler } from './GoldRuler';
import { GoldStoryDialog } from './GoldStoryDialog';
import { useGoldText } from './useGoldText';
import styles from './GoldHistory.module.css';

/** While a story is open the browser tab shows its title; the page's own title comes back afterwards. */
function useStoryTitle(title: string | null) {
  useEffect(() => {
    if (title === null) return;
    const base = document.title;
    const shown = `${title} | diBoaS`;
    document.title = shown;
    return () => {
      // After a client navigation the next page owns the title.
      if (document.title === shown) document.title = base;
    };
  }, [title]);
}

/** Bring the current story back into view, unless its button already is, or the reader has just arrived at the top. */
function showCurrentStory() {
  const button = currentStoryButton();
  const card = document.getElementById('gold-current');
  if (!button || !card || (window.scrollY === 0 && !location.hash)) return;
  const header = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;
  const { top, bottom } = button.getBoundingClientRect();
  if (top >= header && bottom <= window.innerHeight) return;
  card.scrollIntoView({ behavior: 'instant' });
}

export function GoldHistoryPage() {
  const text = useGoldText();
  const { t } = text;
  // Built once per language: the page remounts on a language switch.
  const [stories] = useState(() => goldEvents.map(text.story));
  const [{ search, searchTexts }] = useState(() => {
    const s = createSearch({ locale: text.locale, ...numberMarks(text.numberLocale) });
    return {
      search: s,
      searchTexts: new Map(
        stories.map((st) => [
          st.id,
          s.searchText({
            id: st.id,
            title: st.title,
            summary: st.lead,
            date: st.dateLabel,
            topic: `${st.topicName} ${st.periodName}`,
            yearText: st.yearLabel,
            sections: [st.place, st.whatHappened, st.whyItMatters, st.limits, st.caption ?? ''],
            keywords: st.keywords,
          }),
        ])
      ),
    };
  });
  const [filters, setFilters] = useState<GoldFilters>(NO_FILTERS);
  const archiveScroll = useRef(0);
  const archiveButton = useRef<HTMLButtonElement>(null);
  const picked = useRef(false);
  const { selected, overlay, move, openOverlay, closeOverlay, nextInStory, pickFromArchive } =
    useTimelineHistory(goldEventIds, showCurrentStory);
  const index = Math.max(0, goldEventIds.indexOf(selected));
  const story = stories[index];
  useStoryTitle(overlay === 'story' ? story.title : null);

  /** Safari does not focus a clicked button; without focus the shared hook takes the reader to the card's top. */
  function moveFrom(control: HTMLButtonElement, to: number, source: MoveSource) {
    control.focus({ preventScroll: true });
    move(to, source);
  }

  function pick(id: string) {
    // Read when the archive unmounts, before the next frame.
    picked.current = true;
    pickFromArchive(id);
    requestAnimationFrame(() => {
      picked.current = false;
    });
  }

  return (
    <div className={styles.root}>
      <section id={HISTORY_ID} className={styles.page} aria-labelledby="gold-title">
        <header className={styles.header}>
          <div>
            <h1 id="gold-title">{t('gold-history.page.title')}</h1>
            <p>{t('gold-history.page.intro')}</p>
          </div>
          <button
            ref={archiveButton}
            type="button"
            className={styles.explore}
            aria-haspopup="dialog"
            onClick={() => openOverlay('archive')}
          >
            <LucideIcon icon={BookOpen} size="sm" />
            {t('gold-history.ui.explore')}
          </button>
        </header>

        <nav className={styles.periods} aria-label={t('gold-history.ui.periods')}>
          {goldPeriods.map((p) => (
            <button
              key={p}
              type="button"
              aria-current={story.period === p ? 'true' : undefined}
              onClick={(ev) => moveFrom(ev.currentTarget, firstOfPeriod(p), 'jump')}
            >
              {t(`gold-history.periods.${p}`)}
            </button>
          ))}
        </nav>

        <div className={styles.card}>
          <div
            id="gold-current"
            className={styles.current}
            role="tabpanel"
            aria-labelledby="gold-current-title"
          >
            <div className={styles.cardText}>
              <p className={styles.meta}>{story.dateLabel}</p>
              <p className={styles.place}>
                {story.place} · {story.status}
              </p>
              <h2 id="gold-current-title">{story.title}</h2>
              <p className={styles.lead}>{story.lead}</p>
              <button
                type="button"
                className={`cinema-object is-current ${styles.read}`}
                aria-haspopup="dialog"
                aria-label={t('gold-history.ui.readName', { title: story.title })}
                onClick={() => openOverlay('story')}
              >
                {t('gold-history.ui.read')}
              </button>
            </div>
            <figure className={styles.figure}>
              <div className={styles.frame}>
                <GoldPicture story={story} sizes="(min-width: 1024px) 560px, 100vw" eager />
              </div>
              <figcaption>{story.caption ?? t('gold-history.ui.illustration')}</figcaption>
            </figure>
          </div>

          <div className={`cinema-navigation ${styles.steps}`}>
            <button
              type="button"
              disabled={index === 0}
              onClick={(ev) => moveFrom(ev.currentTarget, index - 1, 'step')}
            >
              <LucideIcon icon={ArrowLeft} size="md" />
              <span>{t('gold-history.ui.previous')}</span>
            </button>
            <p aria-live="polite">
              {t('gold-history.ui.counter', { current: index + 1, total: stories.length })}
            </p>
            <button
              type="button"
              disabled={index === stories.length - 1}
              onClick={(ev) => moveFrom(ev.currentTarget, index + 1, 'step')}
            >
              <span>{t('gold-history.ui.next')}</span>
              <LucideIcon icon={ArrowRight} size="md" />
            </button>
          </div>
        </div>
        {index === stories.length - 1 ? (
          <p className={styles.end}>{t('gold-history.ui.end')}</p>
        ) : null}

        <GoldRuler stories={stories} index={index} text={text} onMove={move} />

        <p className={styles.note}>
          {t('gold-history.ui.disclaimer')}{' '}
          {t('gold-history.ui.reviewed', { date: text.formatDate(goldReviewedAt) })}
        </p>
      </section>

      {overlay === 'story' ? (
        <GoldStoryDialog
          story={story}
          previous={stories[index - 1]}
          next={stories[index + 1]}
          related={story.related.map((id) => stories[goldEventIds.indexOf(id)])}
          text={text}
          onClose={() => closeOverlay('story')}
          onSelect={nextInStory}
        />
      ) : null}
      {overlay === 'archive' ? (
        <GoldArchiveDialog
          stories={stories}
          search={search}
          searchTexts={searchTexts}
          selected={selected}
          filters={filters}
          scrollTop={archiveScroll}
          text={text}
          returnFocusTo={() => (picked.current ? currentStoryButton() : archiveButton.current)}
          onFilter={setFilters}
          onClose={() => closeOverlay('archive')}
          onSelect={pick}
        />
      ) : null}
    </div>
  );
}
