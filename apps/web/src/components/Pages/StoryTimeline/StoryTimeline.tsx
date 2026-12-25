'use client';
/**
 * Short stories on one timeline, with the reading journey of the Bitcoin timeline. A page passes its definition
 * (`lib/timelines`); nothing here knows what the stories are about. The parts of that page that know nothing about Bitcoin are used as they are: selection and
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
import { firstOfPeriod } from '@/lib/timelines/define';
import type { TimelineDefinition } from '@/lib/timelines/types';
import { currentStoryButton, HISTORY_ID } from '../BtcHistory/dom';
import { useStoryTitle } from '../BtcHistory/useStoryTitle';
import { useTimelineHistory } from '../BtcHistory/useTimelineHistory';
import { TimelineArchiveDialog, NO_FILTERS, type TimelineFilters } from './TimelineArchiveDialog';
import { TimelineRuler } from './TimelineRuler';
import { TimelineStage } from './TimelineStage';
import { TimelineStoryDialog } from './TimelineStoryDialog';
import { usePeriodBar } from './usePeriodBar';
import { useTimelineText } from './useTimelineText';
import styles from './StoryTimeline.module.css';

const CAPTION_ID = 'timeline-caption';

/** Bring the current story back into view, unless "Read the story" already is, or the reader has just arrived at the top. */
function showCurrentStory() {
  const label = currentStoryButton()?.querySelector('[data-read]');
  const card = document.getElementById('timeline-current');
  if (!label || !card || (window.scrollY === 0 && !location.hash)) return;
  // Every scroll margin is a little more than the site header, which scrolls away on a low window.
  const header =
    document.querySelector('.minimal-navigation-bar')?.getBoundingClientRect().bottom ?? 0;
  const { top, bottom } = label.getBoundingClientRect();
  if (top >= Math.max(0, header) && bottom <= window.innerHeight) return;
  card.scrollIntoView({ behavior: 'instant' });
}

export function StoryTimeline({ timeline }: { timeline: TimelineDefinition }) {
  const { namespace, eventIds } = timeline;
  const text = useTimelineText(timeline);
  const { t } = text;
  // Built once per language: the page remounts on a language switch.
  const [stories] = useState(() => timeline.events.map(text.story));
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
  const [filters, setFilters] = useState<TimelineFilters>(NO_FILTERS);
  const archiveScroll = useRef(0);
  const archiveButton = useRef<HTMLButtonElement>(null);
  const picked = useRef(false);
  const { selected, overlay, move, openOverlay, closeOverlay, nextInStory, pickFromArchive } =
    useTimelineHistory(eventIds, showCurrentStory);
  const index = Math.max(0, eventIds.indexOf(selected));
  const story = stories[index];
  useStoryTitle(overlay === 'story' ? story.title : null);

  const bar = usePeriodBar(story.period);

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

  const counter = t('story-timeline.ui.counter', { current: index + 1, total: stories.length });
  return (
    <div className={`${styles.root} ${styles[namespace]}`}>
      <header className={styles.intro}>
        <LocaleLink href={ROUTES.LEARN} className={styles.back} prefetch={false}>
          <LucideIcon icon={ArrowLeft} size="xs" />
          {t('learn.redesign.reading.backToLearn')}
        </LocaleLink>
        <h1 id="timeline-title">{t(`${namespace}.page.title`)}</h1>
        <p>{t(`${namespace}.page.intro`)}</p>
      </header>
      <section id={HISTORY_ID} className={styles.cinema} aria-labelledby="timeline-title">
        <div className={styles.toolbar}>
          <nav ref={bar} className={styles.periodBar} aria-label={t('story-timeline.ui.periods')}>
            {timeline.periods.map((p) => (
              <button
                key={p}
                type="button"
                aria-current={story.period === p ? 'true' : undefined}
                aria-label={`${t(`${namespace}.periodsShort.${p}`)}: ${t(`${namespace}.periods.${p}`)}`}
                onClick={(ev) => moveFrom(ev.currentTarget, firstOfPeriod(timeline, p), 'jump')}
              >
                {t(`${namespace}.periodsShort.${p}`)}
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
            {t('story-timeline.ui.explore')}
          </button>
        </div>

        <div
          id="timeline-current"
          className={styles.current}
          role="tabpanel"
          aria-labelledby="timeline-current-title"
        >
          <div className={styles.heading}>
            <p className={styles.date}>{story.dateLabel}</p>
            <p className={styles.where}>
              {story.place} · {story.status}
            </p>
            <h2 id="timeline-current-title">{story.title}</h2>
            <p className={styles.headingLead}>{story.lead}</p>
          </div>
          <TimelineStage
            stories={stories}
            index={index}
            text={text}
            captionId={CAPTION_ID}
            onStep={(to) => move(to, 'step')}
            onOpen={() => openOverlay('story')}
          />
          <p id={CAPTION_ID} className={styles.stageCaption}>
            {story.caption ?? t('story-timeline.ui.illustration')}
          </p>
        </div>

        <div className={`cinema-navigation ${styles.pager}`}>
          <button
            type="button"
            aria-label={t('story-timeline.ui.previous')}
            disabled={index === 0}
            onClick={(ev) => moveFrom(ev.currentTarget, index - 1, 'step')}
          >
            <LucideIcon icon={ArrowLeft} size="md" />
          </button>
          <div>
            <small>{counter}</small>
            <p>
              {index < stories.length - 1
                ? `${t('story-timeline.ui.next')}: ${stories[index + 1].title}`
                : t(`${namespace}.page.end`)}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('story-timeline.ui.next')}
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
        <TimelineRuler stories={stories} index={index} text={text} onMove={move} />
      </section>
      <p className={styles.footNote}>
        {t('story-timeline.ui.disclaimer')}{' '}
        {t('story-timeline.ui.reviewed', { date: text.formatDate(timeline.reviewedAt) })}
      </p>

      {overlay === 'story' ? (
        <TimelineStoryDialog
          story={story}
          previous={stories[index - 1]}
          next={stories[index + 1]}
          related={story.related.map((id) => stories[eventIds.indexOf(id)])}
          text={text}
          onClose={() => closeOverlay('story')}
          onSelect={nextInStory}
        />
      ) : null}
      {overlay === 'archive' ? (
        <TimelineArchiveDialog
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
