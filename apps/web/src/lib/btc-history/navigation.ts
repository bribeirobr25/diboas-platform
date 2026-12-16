/**
 * Routing for the timeline: which story is selected and which overlay is open, as recorded in the URL fragment and in
 * btc-history's fields of `history.state` (btc-history `app/navigation.mjs`, decision D4 there).
 *
 *   #event-<id>   the story is selected, nothing is open
 *   #story-<id>   the story is selected and its dialog is open (shareable)
 */
import type { BtcState } from './history';
import type { Overlay } from './types';

export type ParsedHash = { empty: true } | { empty?: false; id: string; open: boolean };

/** Parse a fragment: a known story, `{empty: true}` for no fragment, or `null` for anything else. */
export function parseHash(
  hash: string | null | undefined,
  ids: readonly string[]
): ParsedHash | null {
  const h = String(hash ?? '').replace(/^#/, '');
  if (!h) return { empty: true };
  const m = h.match(/^(event|story)-(.+)$/);
  if (!m) return null;
  let id = m[2];
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  return ids.includes(id) ? { id, open: m[1] === 'story' } : null;
}

export interface Route {
  /** `null` when the fragment names no known story (the caller keeps the current selection). */
  selectedId: string | null;
  overlay: Overlay | null;
  known: boolean;
}

/** What the page shows for a fragment and btc-history's history state. */
export function routeFrom(
  hash: string | null | undefined,
  state: BtcState | null,
  ids: readonly string[]
): Route {
  const parsed = parseHash(hash, ids);
  if (!parsed) return { selectedId: null, overlay: null, known: false };
  const selectedId = parsed.empty ? ids[0] : parsed.id;
  const overlay: Overlay | null =
    !parsed.empty && parsed.open ? 'story' : state?.overlay === 'archive' ? 'archive' : null;
  return { selectedId, overlay, known: true };
}

/** The fragment for a selection: `#story-<id>` while its dialog is open, `#event-<id>` otherwise. */
export const fragmentFor = (id: string, overlay: Overlay | null) =>
  `#${overlay === 'story' ? 'story' : 'event'}-${id}`;

export type MoveSource = 'step' | 'ruler' | 'jump';
/**
 * How a move is recorded: `step` (sequential: Next/Previous, drag, a neighbour, an adjacent ruler tab) replaces the
 * entry; `jump` (distant ruler tabs, Home/End, periods, "What comes next") pushes one that Back undoes.
 */
export function moveKind(from: number, to: number, source: MoveSource): 'none' | 'step' | 'jump' {
  if (from === to) return 'none';
  if (source === 'step') return 'step';
  if (source === 'ruler') return Math.abs(to - from) === 1 ? 'step' : 'jump';
  return 'jump';
}
