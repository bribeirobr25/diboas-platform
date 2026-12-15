'use client';
/**
 * Opens a native modal <dialog> for as long as the component is mounted (btc-history `useDialog`). The native dialog
 * traps focus and handles Escape itself, so diBoaS's `useFocusTrap` is not used here: a page-only exception approved in
 * DR-2026-11-25-btc-history-port-founder-decisions (decision 7). On close, focus returns to where it was, unless that
 * is gone, the page itself, or a carousel story that is no longer current.
 */
import { useEffect, type RefObject } from 'react';
import { currentStoryButton, scrollToHistory } from './dom';

const swallow = (ev: Event) => ev.stopImmediatePropagation();

export function useModalDialog(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    try {
      if (el && !el.open) el.showModal();
    } catch {
      // showModal throws on a disconnected element; the dialog then renders inline
    }
    document.body.style.overflow = 'hidden';
    return () => {
      // The close this cleanup causes is not the reader's: in development Strict Mode remounts the dialog at once and
      // its queued close event would otherwise reach onClose and go Back.
      if (el?.open) {
        el.addEventListener('close', swallow, { capture: true, once: true });
        el.close();
      }
      document.body.style.overflow = overflow;
      const target =
        previous?.isConnected &&
        previous !== document.body &&
        !previous.matches('.cinema-object:not(.is-current)')
          ? previous
          : currentStoryButton();
      target?.focus({ preventScroll: true });
      // one frame later, once the dialog is gone; a no-op if the page itself has unmounted
      requestAnimationFrame(scrollToHistory);
    };
  }, [ref]);
}
