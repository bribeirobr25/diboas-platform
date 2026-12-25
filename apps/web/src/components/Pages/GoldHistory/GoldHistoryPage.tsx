'use client';
/**
 * "Gold: the story of a metal people value" (docs #392): 22 short stories on one timeline, with the reading journey of
 * the Bitcoin timeline. The parts of that page that know nothing about Bitcoin are used as they are: selection and
 * browser history (`useTimelineHistory`), links and search (`lib/btc-history`). They find this page through `#history`,
 * `.cinema-object.is-current` (the current story's button) and `.cinema-navigation`, so those names are plain classes
 * here, not styles; goldHistoryPage.test.tsx fails if either side drops one.
 */
import { useEffect, useRef, useState } from 'react';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, ArrowRight, BookOpen, LucideIcon } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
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
import { useStoryTitle } from '../BtcHistory/useStoryTitle';
import { useTimelineHistory } from '../BtcHistory/useTimelineHistory';
import { GoldArchiveDialog, NO_FILTERS, type GoldFilters } from './GoldArchiveDialog';
import { GoldRuler } from './GoldRuler';
import { GoldStage } from './GoldStage';
import { GoldStoryDialog } from './GoldStoryDialog';
import { useEdgeFade } from './useEdgeFade';
import { useGoldText } from './useGoldText';
import styles from './GoldHistory.module.css';

const CAPTION_ID = 'gold-caption';

/** Bring the current story back into view, unless "Read the story" already is, or the reader has just arrived at the top. */
function showCurrentStory() {
  const label = currentStoryButton()?.querySelector('[data-read]');
  const card = document.getElementById('gold-current');
  if (!label || !card || (window.scrollY === 0 && !location.hash)) return;
  const header = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;
  const { top, bottom } = label.getBoundingClientRect();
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

  // The chosen period stays in sight inside its bar (the page itself never moves).
  const bar = useRef<HTMLElement>(null);
  useEdgeFade(bar);
  useEffect(() => {
    const el = bar.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && active)
      el.scrollLeft =
        active.offsetLeft - el.offsetLeft - el.clientWidth / 2 + active.clientWidth / 2;
  }, [story.period]);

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

  const counter = t('gold-history.ui.counter', { current: index + 1, total: stories.length });
  return (
    <div className={styles.root}>
      <header className={styles.intro}>
        <LocaleLink href={ROUTES.LEARN} className={styles.back} prefetch={false}>
          <LucideIcon icon={ArrowLeft} size="xs" />
          {t('learn.redesign.reading.backToLearn')}
        </LocaleLink>
        <h1 id="gold-title">{t('gold-history.page.title')}</h1>
        <p>{t('gold-history.page.intro')}</p>
      </header>
      <section id={HISTORY_ID} className={styles.cinema} aria-labelledby="gold-title">
        <div className={styles.toolbar}>
          <nav ref={bar} className={styles.periodBar} aria-label={t('gold-history.ui.periods')}>
            {goldPeriods.map((p) => (
              <button
                key={p}
                type="button"
                aria-current={story.period === p ? 'true' : undefined}
                aria-label={`${t(`gold-history.periodsShort.${p}`)}: ${t(`gold-history.periods.${p}`)}`}
                onClick={(ev) => moveFrom(ev.currentTarget, firstOfPeriod(p), 'jump')}
              >
                {t(`gold-history.periodsShort.${p}`)}
              </button>
            ))}
          </nav>
          <button
            ref={archiveButton}
            type="button"
            className={styles.exploreBar}
            aria-haspopup="dialog"
            onClick={() => openOverlay('archive')}
          >
            <LucideIcon icon={BookOpen} size="sm" />
            {t('gold-history.ui.explore')}
          </button>
        </div>

        <div
          id="gold-current"
          className={styles.current}
          role="tabpanel"
          aria-labelledby="gold-current-title"
        >
          <div className={styles.heading}>
            <p className={styles.date}>{story.dateLabel}</p>
            <p className={styles.where}>
              {story.place} · {story.status}
            </p>
            <h2 id="gold-current-title">{story.title}</h2>
            <p className={styles.headingLead}>{story.lead}</p>
          </div>
          <GoldStage
            stories={stories}
            index={index}
            text={text}
            captionId={CAPTION_ID}
            onStep={(to) => move(to, 'step')}
            onOpen={() => openOverlay('story')}
          />
          <p id={CAPTION_ID} className={styles.stageCaption}>
            {story.caption ?? t('gold-history.ui.illustration')}
          </p>
        </div>

        <div className={`cinema-navigation ${styles.pager}`}>
          <button
            type="button"
            aria-label={t('gold-history.ui.previous')}
            disabled={index === 0}
            onClick={(ev) => moveFrom(ev.currentTarget, index - 1, 'step')}
          >
            <LucideIcon icon={ArrowLeft} size="md" />
          </button>
          <div>
            <small>{counter}</small>
            <p>
              {index < stories.length - 1
                ? `${t('gold-history.ui.next')}: ${stories[index + 1].title}`
                : t('gold-history.ui.end')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('gold-history.ui.next')}
            disabled={index === stories.length - 1}
            onClick={(ev) => moveFrom(ev.currentTarget, index + 1, 'step')}
          >
            <LucideIcon icon={ArrowRight} size="md" />
          </button>
        </div>
        {/* What a step says aloud is the story now shown, not the next one's name beside the counter. */}
        <p className="sr-only" aria-live="polite">
          {counter}: {story.title}
        </p>
        <GoldRuler stories={stories} index={index} text={text} onMove={move} />
      </section>
      <p className={styles.footNote}>
        {t('gold-history.ui.disclaimer')}{' '}
        {t('gold-history.ui.reviewed', { date: text.formatDate(goldReviewedAt) })}
      </p>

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
