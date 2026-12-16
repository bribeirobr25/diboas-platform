/**
 * The one history adapter (plan P18, D-A10b). Inside Next's App Router `history.pushState`/`replaceState` are patched:
 * a state object that already carries Next's `__NA`/`_N` is written unchanged and Next's own URL is not updated
 * (next/dist/client/components/app-router.js). `history.state` read back carries those fields, so passing it back would
 * leave Next's router stale. Every write therefore builds a fresh object from btc-history's own fields, and every read
 * looks only at those fields.
 */
import type { Overlay } from './types';

export interface BtcState {
  /** Set on an entry this page pushed for an open overlay. */
  overlay?: Overlay;
  /** Identifies the overlay entry; the entry beneath carries it as `beneath`. */
  key?: string;
  beneath?: string;
}

type HistoryLike = Pick<History, 'pushState' | 'replaceState'>;

/** btc-history's fields of a history state, or `null` when there are none. */
export function readState(state: unknown): BtcState | null {
  if (!state || typeof state !== 'object') return null;
  const s = state as Record<string, unknown>;
  const out: BtcState = {};
  if (s.overlay === 'story' || s.overlay === 'archive') out.overlay = s.overlay;
  if (typeof s.key === 'string') out.key = s.key;
  if (typeof s.beneath === 'string') out.beneath = s.beneath;
  return Object.keys(out).length ? out : null;
}

/** A new object holding only btc-history's fields (never the object `history.state` returned). */
export function freshState(state: BtcState | null): BtcState | null {
  const read = readState(state);
  return read ? { ...read } : null;
}

/**
 * pushState/replaceState that never throws (WebKit throws SecurityError when called too often) and always writes a
 * fresh state object. Returns whether the write happened.
 */
export function safeWrite(
  history: HistoryLike,
  method: 'pushState' | 'replaceState',
  state: BtcState | null,
  /** Omitted: the entry keeps its address (the page never re-reads location.href to write it back, 5.864). */
  url?: string
): boolean {
  try {
    history[method](freshState(state), '', url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether Next's router manages the current entry (its state carries `__NA`). Next copies `__NA` into a write only from
 * the current entry and repairs only the entry current when its router update commits; on popstate it reloads the
 * page for a non-null state without `__NA`. An in-page link such as the skip link leaves an entry with a null state, so
 * two writes in one tick there (a marker, then a push) would leave the entry beneath without `__NA`, and Back would
 * reload. On such an entry the page writes once and pushes nothing until Next has repaired it.
 */
export const managedByNext = (state: unknown) =>
  Boolean(state && typeof state === 'object' && (state as Record<string, unknown>).__NA);

/** Whether closing an overlay may go Back: only when the current entry is the one this page pushed for it. */
export const ownsEntry = (state: unknown, overlay: Overlay) =>
  readState(state)?.overlay === overlay;

/** A unique key for an overlay entry. */
export const newEntryKey = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
