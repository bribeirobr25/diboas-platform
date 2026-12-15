'use client';
/** The chronology ruler: one tab per record (arrow keys, Home, End) and the jump to what comes next. */
import { useEffect, useRef } from 'react';
import { ArrowRight } from '@/components/UI/LucideIcon';
import { prefersReducedMotion } from './dom';
import type { MoveSource } from '@/lib/btc-history/navigation';
import type { BtcText, StoryView } from './useBtcText';

interface RulerProps {
  stories: readonly StoryView[];
  index: number;
  futureIndex: number;
  text: BtcText;
  onMove: (to: number, source: MoveSource) => void;
}

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

export function Ruler({ stories, index, futureIndex, text, onMove }: RulerProps) {
  const ruler = useRef<HTMLDivElement>(null);
  const selectedId = stories[index].id;

  // Keep the selected tab centred; web fonts can widen the ruler, so centre again once they have loaded.
  useEffect(() => {
    const center = () => {
      const r = ruler.current;
      const active = r?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!r || !active) return;
      r.scrollTo({
        left: active.offsetLeft - r.clientWidth / 2 + active.clientWidth / 2,
        behavior: prefersReducedMotion() ? 'instant' : 'smooth',
      });
    };
    center();
    let live = true;
    if (document.fonts && document.fonts.status !== 'loaded')
      document.fonts.ready.then(() =>
        requestAnimationFrame(() => {
          if (live) center();
        })
      );
    return () => {
      live = false;
    };
  }, [selectedId]);

  return (
    <div className="new-chronology">
      <div ref={ruler} className="journey-ruler" role="tablist" aria-label={text.t('ruler.label')}>
        {stories.map((story, i) => (
          <button
            key={story.id}
            id={`event-tab-${story.id}`}
            aria-labelledby={`event-tab-${story.id} ruler-title-${story.id}`}
            role="tab"
            aria-selected={story.id === selectedId}
            aria-controls="chapter-panel"
            tabIndex={story.id === selectedId ? 0 : -1}
            onClick={() => onMove(i, 'ruler')}
            onKeyDown={(ev) => {
              if (!KEYS.has(ev.key)) return;
              ev.preventDefault();
              const last = stories.length - 1;
              const n =
                ev.key === 'Home'
                  ? 0
                  : ev.key === 'End'
                    ? last
                    : Math.max(0, Math.min(last, i + (ev.key === 'ArrowRight' ? 1 : -1)));
              onMove(n, 'ruler');
              document.getElementById(`event-tab-${stories[n].id}`)?.focus({ preventScroll: true });
            }}
          >
            <i />
            <b>
              {story.kind === 'proposal' ? text.t('ruler.proposal') : text.yearLabel(story.year)}
            </b>{' '}
            <span>{String(i + 1).padStart(2, '0')}</span>
            <span id={`ruler-title-${story.id}`} hidden>
              {story.title}
            </span>
          </button>
        ))}
      </div>
      <button className="future-jump" onClick={() => onMove(futureIndex, 'jump')}>
        {text.t('ruler.futureJump')} <ArrowRight size={16} />
      </button>
    </div>
  );
}
