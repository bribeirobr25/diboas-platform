'use client';
/**
 * Selection and overlays, kept in step with the URL fragment and the browser history (btc-history `Timeline.tsx`,
 * decision D4 there; plan P18 D-A10 and D-A10b). Steps replace the history entry, jumps push one Back undoes, and an
 * open story or archive has its own entry so Back closes it. All writes go through `lib/btc-history/history`, which
 * never passes Next's history state back. Timers and listeners are cleared on unmount (R-1, R-3); routing state read
 * by handlers lives in a ref because popstate can arrive before React re-renders (R-5).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  managedByNext,
  newEntryKey,
  ownsEntry,
  readState,
  safeWrite,
} from '@/lib/btc-history/history';
import { fragmentFor, moveKind, routeFrom, type MoveSource } from '@/lib/btc-history/navigation';
import type { Overlay } from '@/lib/btc-history/types';
import { keepFocusInView, scrollToHistory } from './dom';

const STEP_THROTTLE_MS = 250;
const RETRY_MS = 1000;
const CLOSE_FALLBACK_MS = 1000;
const READING = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** `scrollPage` brings the timeline back into view after a load, Back, a close or an archive pick; pass a module constant. */
export function useTimelineHistory(ids: readonly string[], scrollPage = scrollToHistory) {
  // The server renders the first record with nothing open; the fragment is applied after hydration (D-A10).
  const [selected, setSelected] = useState(ids[0]);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const nav = useRef({
    selected: ids[0],
    overlay: null as Overlay | null,
    key: null as string | null,
    keepAfterClose: false,
    closing: 0,
    token: 0,
    timer: 0,
    stepTimer: 0,
  });

  function show(id: string, next: Overlay | null) {
    nav.current.selected = id;
    nav.current.overlay = next;
    setSelected(id);
    setOverlay(next);
  }

  /** Steps rewrite the URL at most every 250 ms (latest wins) and retry after a failure: WebKit rate-limits history. */
  function flushStep() {
    const n = nav.current;
    window.clearTimeout(n.stepTimer);
    n.stepTimer = 0;
    if (n.overlay) return;
    const url = fragmentFor(n.selected, null);
    if (location.hash !== url && !safeWrite(history, 'replaceState', null, url))
      n.stepTimer = window.setTimeout(flushStep, RETRY_MS);
  }

  /** Move to another story. Steps replace the history entry; jumps push one that Back undoes. */
  function move(to: number, source: MoveSource) {
    if (to < 0 || to >= ids.length) return;
    const n = nav.current;
    const planned = moveKind(ids.indexOf(n.selected), to, source);
    // A jump pushes; on an entry Next does not manage yet it is recorded as a step instead (see managedByNext).
    const kind = planned === 'jump' && !managedByNext(history.state) ? 'step' : planned;
    if (kind === 'none') return;
    const id = ids[to];
    if (kind === 'step') {
      show(id, null);
      if (!n.stepTimer) {
        flushStep();
        n.stepTimer = window.setTimeout(flushStep, STEP_THROTTLE_MS);
      }
    } else {
      flushStep();
      const pushed = safeWrite(history, 'pushState', null, fragmentFor(id, null));
      show(id, null);
      if (!pushed) n.stepTimer = window.setTimeout(flushStep, RETRY_MS);
    }
    keepFocusInView();
  }

  /** Open the story or the archive with its own entry; the entry beneath is marked with the same key. */
  function openOverlay(next: Overlay) {
    const n = nav.current;
    if (n.overlay) return;
    flushStep();
    if (!managedByNext(history.state)) {
      // One write, no entry of its own: the overlay closes in place, as one opened from a shared link does.
      if (next === 'story')
        safeWrite(history, 'replaceState', null, fragmentFor(n.selected, 'story'));
      n.key = null;
      show(n.selected, next);
      return;
    }
    const key = newEntryKey();
    const marked = safeWrite(history, 'replaceState', { beneath: key });
    const pushed =
      marked &&
      safeWrite(
        history,
        'pushState',
        { overlay: next, key },
        next === 'story' ? fragmentFor(n.selected, 'story') : undefined
      );
    n.key = pushed ? key : null;
    show(n.selected, next);
  }

  /** "Next" inside the story: the dialog stays open and the entry is rewritten, so a reload reopens that story. */
  function nextInStory(id: string) {
    nav.current.selected = id;
    safeWrite(history, 'replaceState', readState(history.state), fragmentFor(id, 'story'));
    setSelected(id);
  }

  /** Picking from the archive replaces the archive's entry: Back returns to the story selected before it opened. */
  function pickFromArchive(id: string) {
    if (nav.current.closing) return;
    safeWrite(history, 'replaceState', null, fragmentFor(id, null));
    show(id, null);
    requestAnimationFrame(scrollPage);
  }

  /** Close without going Back. fromFallback: Back was requested but no popstate came; keep the newer story if it does. */
  function closeLocally(fromFallback = false) {
    const n = nav.current;
    n.closing = 0;
    window.clearTimeout(n.timer);
    n.keepAfterClose = fromFallback && n.overlay === 'story';
    if (!fromFallback) n.key = null;
    const replaced = safeWrite(history, 'replaceState', null, fragmentFor(n.selected, null));
    show(n.selected, null);
    if (!replaced) n.stepTimer = window.setTimeout(flushStep, RETRY_MS);
  }

  /**
   * The one way overlays close (✕, Escape, backdrop, native close, Back). It goes Back only when the current entry is
   * the one this page pushed, so it never leaves the site; repeated requests wait for popstate, and if none arrives
   * within a second the overlay closes locally.
   */
  function closeOverlay(which: Overlay) {
    const n = nav.current;
    if (n.closing || n.overlay !== which) return;
    if (!ownsEntry(history.state, which)) {
      closeLocally();
      return;
    }
    const token = ++n.token;
    n.closing = token;
    n.timer = window.setTimeout(() => {
      if (n.closing === token) closeLocally(true);
    }, CLOSE_FALLBACK_MS);
    history.back();
  }

  // Apply the fragment once after hydration, before paint (D-A10). A #story- link this page did not push opens the
  // story without adding entries; it closes in place and Back goes wherever the reader came from.
  useLayoutEffect(() => {
    const n = nav.current;
    const state = readState(history.state);
    if (state?.overlay) n.key = state.key ?? null;
    const route = routeFrom(location.hash, state, ids);
    if (route.known && route.selectedId && (route.selectedId !== n.selected || route.overlay))
      show(route.selectedId, route.overlay);
  }, [ids]);

  useEffect(() => {
    const n = nav.current;
    history.scrollRestoration = 'manual';
    let live = true;
    // A slow font must not pull back a reader who has begun to read (scrolled, tapped or typed) meanwhile.
    let reading = false;
    const markReading = () => {
      reading = true;
    };
    READING.forEach((type) => window.addEventListener(type, markReading, { passive: true }));
    const scrollWhenReady = () => {
      reading = false;
      const ready = document.fonts?.ready ?? Promise.resolve();
      ready.then(() => {
        if (live && !reading) requestAnimationFrame(scrollPage);
      });
    };
    const sync = () => {
      window.clearTimeout(n.timer);
      window.clearTimeout(n.stepTimer);
      n.stepTimer = 0;
      n.closing = 0;
      const state = readState(history.state);
      const route = routeFrom(location.hash, state, ids);
      if (!route.known || !route.selectedId) return;
      let id = route.selectedId;
      const keep = n.overlay === 'story' || n.keepAfterClose;
      n.keepAfterClose = false;
      // Closing a story read with "Next": the entry beneath still names the story it was opened from. Keep the newer.
      if (
        keep &&
        !route.overlay &&
        n.key !== null &&
        state?.beneath === n.key &&
        id !== n.selected
      ) {
        id = n.selected;
        safeWrite(history, 'replaceState', state, fragmentFor(id, null));
      }
      n.key = route.overlay ? (state?.key ?? null) : null;
      if (id === n.selected && route.overlay === n.overlay) return;
      show(id, route.overlay);
      if (!route.overlay) scrollWhenReady();
    };
    scrollWhenReady();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      live = false;
      // Always 'auto', the browser's own: after Back this page's entry still says 'manual', and handing that on made the
      // next page open where the timeline had been.
      history.scrollRestoration = 'auto';
      READING.forEach((type) => window.removeEventListener(type, markReading));
      window.clearTimeout(n.timer);
      window.clearTimeout(n.stepTimer);
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, [ids, scrollPage]);

  return { selected, overlay, move, openOverlay, closeOverlay, nextInStory, pickFromArchive };
}
