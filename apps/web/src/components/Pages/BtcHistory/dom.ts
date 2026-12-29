/**
 * DOM helpers shared by the timeline's dialogs and controls. Scoped to the page's `#history` section so they never
 * touch the rest of the site.
 */
import type { MouseEvent } from 'react';

export const HISTORY_ID = 'history';
const section = () => document.getElementById(HISTORY_ID);

/** Scroll the timeline section into view without animation (the header offset comes from scroll-margin-top). */
export function scrollToHistory() {
  section()?.scrollIntoView({ behavior: 'instant' });
}

/** The carousel's current story button, if rendered. */
export const currentStoryButton = () =>
  section()?.querySelector<HTMLElement>('.cinema-object.is-current') ?? null;

/**
 * Focus the picture a swipe, a drag or a tap goes to, without scrolling. A swipe focuses nothing, Safari does not focus
 * a tapped button, and a dragged mouse leaves the focus on the old picture; Enter must open the story that is shown.
 */
export function focusPicture(id: string) {
  section()
    ?.querySelector<HTMLElement>(`.cinema-object[data-story="${id}"]`)
    ?.focus({ preventScroll: true });
}

/**
 * A click on a modal <dialog> itself is on its backdrop only when it lands outside the dialog box; inside, it is on
 * the dialog's padding or scrollbar, which must not close it.
 */
export function onBackdrop(ev: MouseEvent<HTMLDialogElement>): boolean {
  if (ev.target !== ev.currentTarget) return false;
  const r = ev.currentTarget.getBoundingClientRect();
  return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
}

/**
 * Whether the reader asked for reduced motion, or the page's motion is paused while it boots. Safe where matchMedia is
 * absent (R-9).
 */
export function prefersReducedMotion(): boolean {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  } catch {
    // no matchMedia: treat as no preference
  }
  return Boolean(section()?.closest('.paused'));
}

/**
 * After a move made with a control in the timeline, keep that control in view instead of scrolling the section to its
 * top (WCAG 2.4.11). If the arrow just used became disabled (first or last story), focus moves to the other arrow.
 * Where nothing has the focus (Safari does not give it to a clicked button) the page stays as it is.
 */
export function keepFocusInView() {
  const used = document.activeElement as HTMLElement | null;
  requestAnimationFrame(() => {
    let active = document.activeElement as HTMLElement | null;
    if (
      (!active || active === document.body || (active as HTMLButtonElement).disabled) &&
      used?.closest('.cinema-navigation')
    ) {
      active =
        [
          ...(section()?.querySelectorAll<HTMLButtonElement>('.cinema-navigation button') ?? []),
        ].find((b) => !b.disabled) ?? null;
      active?.focus({ preventScroll: true });
    }
    if (active && active !== document.body && section()?.contains(active))
      active.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    else if (used && used !== document.body) scrollToHistory();
  });
}
