'use client';
/**
 * The shell of the page's two dialogs. Focus stays inside and returns to the control that opened it (`useFocusTrap`,
 * the house rule for modals); Escape, the close button and a click on the backdrop close it. Rendered at the end of
 * `body` so the site header cannot cover it.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { LucideIcon, X } from '@/components/UI/LucideIcon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import styles from './GoldHistory.module.css';

interface GoldDialogProps {
  titleId: string;
  closeLabel: string;
  /** Shown beside the close button while the reader scrolls. */
  bar: string;
  /** The scrolling element, for owners that keep or reset its position. */
  scrollRef: RefObject<HTMLDivElement>;
  returnFocusTo: () => HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
}

export function GoldDialog({
  titleId,
  closeLabel,
  bar,
  scrollRef,
  returnFocusTo,
  onClose,
  children,
}: GoldDialogProps) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box as RefObject<HTMLElement>, true, { onEscape: onClose, returnFocusTo });
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return createPortal(
    <div
      className={styles.backdrop}
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        className={styles.dialog}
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
