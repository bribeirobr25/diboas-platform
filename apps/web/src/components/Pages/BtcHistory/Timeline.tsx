'use client';
/** The timeline: toolbar, record boundary, heading, carousel, navigation, ruler and the two dialogs. */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, Plus } from '@/components/UI/LucideIcon';
import { eventIds, events, imageFor, milestones, timeline } from '@/lib/btc-history/data';
import { createSearch, numberMarks, type SearchText } from '@/lib/btc-history/search';
import { ArchiveDialog } from './ArchiveDialog';
import { Carousel } from './Carousel';
import { PeriodNavigation } from './PeriodNavigation';
import { Ruler } from './Ruler';
import { StoryDialog } from './StoryDialog';
import { HISTORY_ID } from './dom';
import { useArchiveFilters } from './useArchiveFilters';
import { useTimelineHistory } from './useTimelineHistory';
import type { BtcText } from './useBtcText';

const FUTURE_INDEX = events.indexOf(milestones[0]);

interface TimelineProps {
  text: BtcText;
  paused: boolean;
  onToggleMotion: () => void;
}

export function Timeline({ text, paused, onToggleMotion }: TimelineProps) {
  const { t } = text;
  // Built once per language (lazy initial state); the page remounts on a language switch.
  const [stories] = useState(() => events.map(text.story));
  const [{ search, searchTexts }] = useState(() => {
    const s = createSearch({ locale: text.locale, ...numberMarks(text.numberLocale) });
    return {
      search: s,
      searchTexts: new Map<string, SearchText>(
        stories.map((st) => [
          st.id,
          s.searchText({ ...st, sections: st.sections.map(([, body]) => body) }),
        ])
      ),
    };
  });
  const archiveFilters = useArchiveFilters();
  const { selected, overlay, move, openOverlay, closeOverlay, nextInStory, pickFromArchive } =
    useTimelineHistory(eventIds);
  const index = Math.max(0, eventIds.indexOf(selected));
  const e = stories[index];
  const reviewed = text.formatDate(timeline.metadata.reviewedAt);
  const image = imageFor(e.art);

  // While a story is open the tab shows its title (D-A12). The title in place when it opened comes back on close or
  // unmount, and only while the tab still shows the story's title: after a client navigation the next page owns it.
  const storyTitle = useRef<{ base: string; shown: string } | null>(null);
  useEffect(() => {
    const open = storyTitle.current;
    if (overlay === 'story') {
      const shown = `${e.title} | diBoaS`;
      storyTitle.current = { base: open ? open.base : document.title, shown };
      document.title = shown;
    } else if (open) {
      if (document.title === open.shown) document.title = open.base;
      storyTitle.current = null;
    }
  }, [overlay, e.title]);
  useEffect(
    () => () => {
      const open = storyTitle.current;
      if (open && document.title === open.shown) document.title = open.base;
    },
    []
  );

  return (
    <section
      id={HISTORY_ID}
      className={`history-cinema era-${e.theme} record-${e.kind}`}
      aria-labelledby="history-title"
    >
      <header className="cinema-toolbar">
        <span>{t('toolbar.brand')}</span>
        <PeriodNavigation
          stories={stories}
          index={index}
          text={text}
          onJump={(to) => move(to, 'jump')}
        />
        <button onClick={() => openOverlay('archive')} aria-haspopup="dialog">
          {t('toolbar.findStory')} <Plus size={14} />
        </button>
      </header>
      <div className={`era-boundary ${e.kind !== 'history' ? 'is-future' : ''}`}>
        <span>{e.kind === 'history' ? t('boundary.history') : t('boundary.beyond')}</span>
        <span>
          {e.kind === 'history'
            ? t('boundary.reviewed', { date: reviewed })
            : e.kind === 'milestone'
              ? t('boundary.milestone')
              : t('boundary.proposal')}
        </span>
      </div>
      <div
        className="cinema-heading"
        id="chapter-panel"
        role="tabpanel"
        aria-labelledby={`event-tab-${e.id}`}
      >
        <span>
          {e.date} / {text.status(e)}
        </span>
        <h2 id="history-title">{e.title}</h2>
        <p>{e.lead}</p>
      </div>
      <Carousel
        stories={stories}
        index={index}
        text={text}
        onStep={(to) => move(to, 'step')}
        onOpen={() => openOverlay('story')}
      />
      <div className="cinema-caption">
        <span>{text.imageLabel(image, 'carousel.aiIllustration')}</span>
        <span>
          {t('carousel.plainEnglish')}
          <br />
          {t('carousel.evidenceIncluded')}
        </span>
      </div>
      <div className="cinema-navigation">
        <button
          aria-label={t('carousel.previous')}
          disabled={index === 0}
          onClick={() => move(index - 1, 'step')}
        >
          <ArrowLeft size={20} />
        </button>
        <div aria-live="polite">
          <small>
            {t('carousel.counter', {
              current: String(index + 1).padStart(2, '0'),
              total: stories.length,
            })}
          </small>
          <p>
            {index < stories.length - 1
              ? t('carousel.nextTitle', { title: stories[index + 1].title })
              : t('carousel.end')}
          </p>
        </div>
        <button
          aria-label={t('carousel.next')}
          disabled={index === stories.length - 1}
          onClick={() => move(index + 1, 'step')}
        >
          <ArrowRight size={20} />
        </button>
      </div>
      <Ruler stories={stories} index={index} futureIndex={FUTURE_INDEX} text={text} onMove={move} />
      <div className="timeline-meta">
        <span>{t('meta.spacing', { date: reviewed })}</span>
        <div className="timeline-tools">
          <button className="motion-control" onClick={onToggleMotion}>
            {paused ? <Play size={13} /> : <Pause size={13} />}{' '}
            {paused ? t('meta.motionPaused') : t('meta.pauseMotion')}
          </button>
          <button onClick={() => openOverlay('archive')}>{t('meta.browse')}</button>
        </div>
      </div>
      {overlay === 'story' ? (
        <StoryDialog
          key={selected}
          story={e}
          next={stories[index + 1]}
          reviewed={reviewed}
          text={text}
          onClose={() => closeOverlay('story')}
          onSelect={(s) => nextInStory(s.id)}
        />
      ) : null}
      {overlay === 'archive' ? (
        <ArchiveDialog
          stories={stories}
          search={search}
          searchTexts={searchTexts}
          selected={selected}
          reviewed={reviewed}
          filters={archiveFilters}
          text={text}
          onClose={() => closeOverlay('archive')}
          onSelect={(s) => pickFromArchive(s.id)}
        />
      ) : null}
    </section>
  );
}
