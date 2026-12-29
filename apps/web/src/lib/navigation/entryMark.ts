/**
 * A name for the current entry of the browser's history, so that a page can tell on the way Back that it is the one the
 * reader left. An entry a timeline pushed has a key already; one reached by a link gets its mark when the reader leaves.
 */
import { managedByNext, newEntryKey, readState } from '@/lib/btc-history/history';

const MARK = 'leftAt';

export const markOf = (): string | undefined =>
  readState(history.state)?.key ??
  (history.state as Record<string, string | undefined> | null)?.[MARK];

/** With Next's own fields, or Back would load the page anew. A browser may refuse: then there is no mark. */
export function markEntry(): string | undefined {
  const known = markOf();
  if (known || !managedByNext(history.state)) return known;
  const mark = newEntryKey();
  try {
    history.replaceState({ ...history.state, [MARK]: mark }, '');
    return mark;
  } catch {
    return undefined;
  }
}
