'use client';
/** The chronology: one tab per story, moved with the arrow keys, Home and End. It scrolls inside itself. */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { MoveSource } from '@/lib/btc-history/navigation';
import { prefersReducedMotion } from '../BtcHistory/dom';
import type { TimelineStory, TimelineText } from './useTimelineText';
import styles from './StoryTimeline.module.css';

interface TimelineRulerProps {
  stories: readonly TimelineStory[];
  index: number;
  text: TimelineText;
  onMove: (to: number, source: MoveSource) => void;
}

export function TimelineRuler({ stories, index, text, onMove }: TimelineRulerProps) {
  const ruler = useRef<HTMLDivElement>(null);
  const selectedId = stories[index].id;

  useEffect(() => {
    const el = ruler.current;
    const active = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !active) return;
    el.scrollTo({
      left: active.offsetLeft - el.clientWidth / 2 + active.clientWidth / 2,
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }, [selectedId]);

  const target = (ev: KeyboardEvent, from: number) => {
    // Alt+Left and the like belong to the browser.
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return null;
    const { key } = ev;
    if (key === 'Home') return 0;
    if (key === 'End') return stories.length - 1;
    if (key === 'ArrowLeft') return Math.max(0, from - 1);
    if (key === 'ArrowRight') return Math.min(stories.length - 1, from + 1);
    return null;
  };

  return (
    <div
      ref={ruler}
      className={styles.ruler}
      role="tablist"
      aria-label={text.t('story-timeline.ui.ruler')}
    >
      {stories.map((s, i) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          id={`timeline-tab-${s.id}`}
          aria-selected={i === index}
          aria-controls="timeline-current"
          aria-label={text.t('story-timeline.ui.goTo', { title: `${s.yearLabel}, ${s.title}` })}
          tabIndex={i === index ? 0 : -1}
          onClick={() => onMove(i, 'ruler')}
          onKeyDown={(ev) => {
            const to = target(ev, i);
            if (to === null) return;
            ev.preventDefault();
            onMove(to, 'ruler');
            document
              .getElementById(`timeline-tab-${stories[to].id}`)
              ?.focus({ preventScroll: true });
          }}
        >
          <i aria-hidden="true" />
          <span>{s.yearLabel}</span>
          <small aria-hidden="true">{String(i + 1).padStart(2, '0')}</small>
        </button>
      ))}
    </div>
  );
}
