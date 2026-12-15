'use client';
/** The stage: the current story and up to two neighbours on each side, draggable, keyboard-reachable. */
import type { CSSProperties } from 'react';
import { useCarouselDrag } from './useCarouselDrag';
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
  const { drag, handlers, consumeDragClick } = useCarouselDrag((direction) =>
    onStep(index + direction)
  );
  const current = stories[index];
  return (
    <div className={`cinema-stage ${drag ? 'is-dragging' : ''}`} {...handlers}>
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
            tabIndex={isCurrent ? 0 : -1}
            aria-label={
              isCurrent
                ? readStoryName(story, text)
                : text.t('carousel.goTo', { year: text.yearLabel(story.year), title: story.title })
            }
            onClick={(ev) => {
              if (consumeDragClick(ev.detail)) return;
              if (isCurrent) onOpen();
              else onStep(i);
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
