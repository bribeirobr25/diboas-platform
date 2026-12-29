'use client';
/** The stage: the current story and up to two neighbours on each side, draggable, keyboard-reachable. */
import { useRef, type CSSProperties } from 'react';
import { focusPicture } from './dom';
import { useCarouselDrag } from './useCarouselDrag';
import { useZoomedMark } from './useZoomedMark';
import { TimelineImage } from './TimelineImage';
import type { BtcText, StoryView } from './useBtcText';

const NEIGHBOURS = 2;

/**
 * Accessible name of the current story (WCAG 2.5.3, label in name): the image caption, when there is one, then
 * "READ THE STORY", then the title unless the caption already says it. " · " becomes a comma screen readers pause on.
 */
function readStoryName(story: StoryView, text: BtcText): string {
  const caption = text.image(story.art).caption?.trim().replace(/ · /g, ', ');
  const plain = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  if (!caption) return text.t('carousel.readStoryName', { title: story.title });
  return plain(caption) === plain(story.title)
    ? text.t('carousel.readStoryCaptionName', { caption })
    : text.t('carousel.readStoryCaptionTitleName', { caption, title: story.title });
}

interface CarouselProps {
  stories: readonly StoryView[];
  index: number;
  text: BtcText;
  onStep: (to: number) => void;
  onOpen: () => void;
}

export function Carousel({ stories, index, text, onStep, onOpen }: CarouselProps) {
  const stage = useRef<HTMLDivElement>(null);
  useZoomedMark(stage);
  function step(to: number) {
    if (to < 0 || to >= stories.length) return;
    focusPicture(stories[to].id);
    onStep(to);
  }
  const { drag, handlers, consumeDragClick } = useCarouselDrag(stage, (direction) =>
    step(index + direction)
  );
  const current = stories[index];
  return (
    <div ref={stage} className={`cinema-stage ${drag ? 'is-dragging' : ''}`} {...handlers}>
      <span className="cinema-year" aria-hidden="true">
        {current.kind === 'proposal' ? '?' : text.yearLabel(current.year)}
      </span>
      <div className="cinema-floor" />
      {stories.map((story, i) => {
        if (Math.abs(i - index) > NEIGHBOURS) return null;
        const offset = i - index + drag;
        const isCurrent = i === index;
        const style = {
          '--offset': offset,
          '--distance': Math.abs(offset),
          zIndex: 10 - Math.abs(i - index),
          opacity: Math.max(0.16, 1 - Math.abs(offset) * 0.48),
        } as CSSProperties;
        return (
          <button
            key={story.id}
            className={`cinema-object ${isCurrent ? 'is-current' : ''}`}
            style={style}
            data-story={story.id}
            tabIndex={isCurrent ? 0 : -1}
            aria-label={
              isCurrent
                ? readStoryName(story, text)
                : text.t('carousel.goTo', { year: text.yearLabel(story.year), title: story.title })
            }
            onClick={(ev) => {
              if (consumeDragClick(ev.detail)) return;
              if (isCurrent) onOpen();
              else step(i);
            }}
          >
            <div className="cinema-object-art">
              <TimelineImage
                art={story.art}
                context="carousel"
                text={text.image(story.art)}
                priority={isCurrent}
              />
            </div>{' '}
            <span className="cinema-object-label">
              {isCurrent ? <>{text.t('carousel.readStory')} ↗</> : text.yearLabel(story.year)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
