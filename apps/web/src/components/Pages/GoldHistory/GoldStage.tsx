'use client';
/**
 * The stage: the current story's picture whole, its neighbours beside it, smaller and never over or behind it (a real
 * object must not show through a drawing that says it is not historical). The drag comes from the Bitcoin timeline and
 * is used as it is. It focuses nothing after a swipe, and leaves a dragged mouse's focus on the old picture, so every
 * step here first focuses the picture it goes to, without scrolling: then the page stays where it is (`keepFocusInView`
 * would otherwise go to the timeline's top) and Enter opens the story that is shown.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { useCarouselDrag } from '../BtcHistory/useCarouselDrag';
import { GoldPicture } from './GoldPicture';
import type { GoldStory, GoldText } from './useGoldText';
import styles from './GoldHistory.module.css';

/** Two on each side from 1000 px; below, the outer ones are absent and their pictures are not loaded (CSS). */
const NEIGHBOURS = 2;
const ART_ID = 'gold-art';
/** A picture stepped to by a click glides under the pointer: a second quick click is still meant for the stage. */
const GLIDE_MS = 450;
const SIZES = '(min-width: 1000px) 440px, (min-width: 600px) 400px, min(300px, 78vw)';

interface GoldStageProps {
  stories: readonly GoldStory[];
  index: number;
  text: GoldText;
  /** The id of the current picture's caption, which belongs to its description. */
  captionId: string;
  onStep: (to: number) => void;
  onOpen: () => void;
}

export function GoldStage({ stories, index, text, captionId, onStep, onOpen }: GoldStageProps) {
  const { t } = text;
  const stage = useRef<HTMLDivElement>(null);
  const steppedAt = useRef(-GLIDE_MS);
  const focused = useRef<Element | null>(null);
  function step(to: number) {
    if (to < 0 || to >= stories.length) return;
    stage.current
      ?.querySelector<HTMLElement>(`[data-story="${stories[to].id}"]`)
      ?.focus({ preventScroll: true });
    onStep(to);
  }
  const { drag, handlers, consumeDragClick } = useCarouselDrag((d) => step(index + d));
  const story = stories[index];

  // On an enlarged page one finger moves the page, not the story (see `[data-zoomed]`).
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const mark = () => stage.current?.toggleAttribute('data-zoomed', view.scale > 1.01);
    mark();
    view.addEventListener('resize', mark);
    return () => view.removeEventListener('resize', mark);
  }, []);

  // Back can take the focused picture off the stage; the focus then goes to the one that is shown.
  useEffect(() => {
    if (!focused.current || focused.current.isConnected) return;
    focused.current = null;
    if (document.activeElement === document.body)
      stage.current?.querySelector<HTMLElement>('.is-current')?.focus({ preventScroll: true });
  }, [index]);

  return (
    <div
      ref={stage}
      className={`${styles.stage} ${drag ? styles.dragging : ''}`}
      id="gold-stage"
      onFocus={(ev) => (focused.current = ev.target)}
      onBlur={() => (focused.current = null)}
      {...handlers}
    >
      {/* Only an exact year can stand alone in large figures. */}
      {story.approximate ? null : (
        <span className={styles.bigYear} aria-hidden="true">
          {story.yearLabel}
        </span>
      )}
      <div className={styles.floor} />
      {stories.map((s, i) => {
        const away = Math.abs(i - index);
        if (away > NEIGHBOURS) return null;
        const current = away === 0;
        const offset = i - index + drag;
        const style = {
          '--offset': offset,
          '--distance': Math.abs(offset),
          zIndex: 10 - away,
          opacity: Math.max(0.16, 1 - Math.abs(offset) * 0.48),
        } as CSSProperties;
        const classes = [
          'cinema-object',
          current ? 'is-current' : '',
          styles.object,
          away === NEIGHBOURS ? styles.outer : '',
          s.image.kind === 'drawing' ? styles.drawing : '',
        ];
        return (
          <button
            key={s.id}
            type="button"
            className={classes.filter(Boolean).join(' ')}
            style={style}
            data-story={s.id}
            tabIndex={current ? 0 : -1}
            aria-haspopup={current ? 'dialog' : undefined}
            aria-label={
              current
                ? t('gold-history.ui.readName', { title: s.title })
                : t('gold-history.ui.goTo', { title: `${s.yearLabel}, ${s.title}` })
            }
            aria-describedby={current ? `${ART_ID} ${captionId}` : undefined}
            onClick={(ev) => {
              if (consumeDragClick(ev.detail)) return;
              if (!current) {
                steppedAt.current = ev.timeStamp;
                step(i);
              } else if (ev.detail === 0 || ev.timeStamp - steppedAt.current > GLIDE_MS) onOpen();
            }}
          >
            <span id={current ? ART_ID : undefined} className={styles.objectArt}>
              <GoldPicture story={s} sizes={SIZES} eager={current} decorative={!current} />
            </span>
            {current ? (
              <span className={styles.readLabel} data-read="">
                {t('gold-history.ui.read')}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
