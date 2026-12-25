'use client';
/**
 * The shell of the page's two dialogs. Focus stays inside and returns to the control that opened it (`useFocusTrap`,
 * the house rule for modals). The rest of the page is `inert` meanwhile: the trap alone acts only on the first and last
 * control, and Safari's Tab skips buttons, so there it walked out into the page behind. Escape, the close button and a click on the backdrop close it. Rendered at the end of
 * `body` so the site header cannot cover it.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { LucideIcon, X } from '@/components/UI/LucideIcon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { TimelineDefinition } from '@/lib/timelines/types';
import styles from './StoryTimeline.module.css';

interface TimelineDialogProps {
  /** The dialog stands outside the page, so it carries the timeline's colours itself. */
  timeline: TimelineDefinition;
  titleId: string;
  closeLabel: string;
  /** Shown beside the close button while the reader scrolls. */
  bar: string;
  /** The scrolling element, for owners that keep or reset its position. */
  scrollRef: RefObject<HTMLDivElement>;
  returnFocusTo: () => HTMLElement | null;
  /** Room for a picture beside the text. */
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function TimelineDialog({
  timeline,
  titleId,
  closeLabel,
  bar,
  scrollRef,
  returnFocusTo,
  wide = false,
  onClose,
  children,
}: TimelineDialogProps) {
  const box = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  // Before the trap: cleanups run in this order, and focus cannot return to a control that is still inert.
  useEffect(() => {
    const behind = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== backdrop.current && !el.inert
    );
    behind.forEach((el) => {
      el.inert = true;
    });
    return () =>
      behind.forEach((el) => {
        el.inert = false;
      });
  }, []);
  // `keepScroll`: the current picture's button is taller than a phone's free height, and a plain focus moved the page.
  useFocusTrap(box as RefObject<HTMLElement>, true, {
    onEscape: onClose,
    returnFocusTo,
    keepScroll: true,
  });
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return createPortal(
    <div
      ref={backdrop}
      className={`${styles.backdrop} ${styles[timeline.namespace]}`}
      // A press that starts and ends on the backdrop closes: not a text selection dragged out of the dialog.
      onMouseDown={(ev) => {
        pressedBackdrop.current = ev.target === ev.currentTarget;
      }}
      onClick={(ev) => {
        if (pressedBackdrop.current && ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        className={`${styles.dialog} ${wide ? styles.dialogWide : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.dialogBar}>
          <span>{bar}</span>
          <button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>
            <LucideIcon icon={X} size="md" />
          </button>
        </div>
        <div ref={scrollRef} className={styles.dialogBody}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
