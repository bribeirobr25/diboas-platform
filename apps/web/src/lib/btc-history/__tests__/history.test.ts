/**
 * The history adapter against a fake of Next's patched History API (plan P18, D-A10b). Next's patch writes a state
 * object that already carries `__NA`/`_N` unchanged and skips its own URL update
 * (next/dist/client/components/app-router.js); the adapter must never hand it such an object.
 */
import { describe, expect, it } from 'vitest';
import {
  freshState,
  managedByNext,
  newEntryKey,
  ownsEntry,
  readState,
  safeWrite,
  type BtcState,
} from '../history';

/** A History-like object with Next's early return: records whether Next would have updated its router. */
function nextLikeHistory() {
  let state: Record<string, unknown> | null = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: {} };
  const routerUpdates: string[] = [];
  const write = (data: Record<string, unknown> | null, url?: string) => {
    if (data?.__NA || data?._N) {
      state = data;
      return;
    }
    // Next copies its fields only from the CURRENT entry (copyNextJsInternalHistoryState).
    const copied: Record<string, unknown> = { ...(data ?? {}) };
    if (state?.__NA) copied.__NA = state.__NA;
    if (state?.__PRIVATE_NEXTJS_INTERNALS_TREE)
      copied.__PRIVATE_NEXTJS_INTERNALS_TREE = state.__PRIVATE_NEXTJS_INTERNALS_TREE;
    if (url) routerUpdates.push(url);
    state = copied;
  };
  return {
    get state() {
      return state;
    },
    /** An in-page link (the skip link) leaves a new entry with a null state. */
    followInPageLink() {
      state = null;
    },
    routerUpdates,
    pushState: (data: Record<string, unknown> | null, _: string, url?: string) => write(data, url),
    replaceState: (data: Record<string, unknown> | null, _: string, url?: string) =>
      write(data, url),
  };
}

describe('readState / freshState', () => {
  it('should read only btc-history fields and ignore Next fields', () => {
    expect(readState({ __NA: true, overlay: 'story', key: 'k', other: 1 })).toEqual({
      overlay: 'story',
      key: 'k',
    });
    expect(readState({ __NA: true })).toBeNull();
    expect(readState(null)).toBeNull();
    expect(readState('x')).toBeNull();
    expect(readState({ overlay: 'other', beneath: 'b' })).toEqual({ beneath: 'b' });
  });

  it('should return a new object, never the one it was given', () => {
    const given = { overlay: 'story', key: 'k', __NA: true } as unknown as BtcState;
    const fresh = freshState(given);
    expect(fresh).not.toBe(given);
    expect(fresh).toEqual({ overlay: 'story', key: 'k' });
  });
});

describe('safeWrite against Next-like history', () => {
  it('should let Next update its router on every write, even when passed history.state back', () => {
    const h = nextLikeHistory();
    safeWrite(h as unknown as History, 'pushState', { overlay: 'story', key: 'a' }, '#story-psbt');
    // the exact mistake btc-history made inside Next: passing history.state (which now carries __NA) back
    safeWrite(
      h as unknown as History,
      'replaceState',
      h.state as unknown as BtcState,
      '#story-csv'
    );
    safeWrite(h as unknown as History, 'replaceState', null, '#event-csv');
    expect(h.routerUpdates).toEqual(['#story-psbt', '#story-csv', '#event-csv']);
    expect(readState(h.state)).toBeNull();
  });

  it('should keep btc-history fields through Next copying its own', () => {
    const h = nextLikeHistory();
    safeWrite(
      h as unknown as History,
      'pushState',
      { overlay: 'archive', key: 'k1' },
      '#event-psbt'
    );
    expect(ownsEntry(h.state, 'archive')).toBe(true);
    expect(ownsEntry(h.state, 'story')).toBe(false);
    expect(h.state).toMatchObject({ __NA: true, overlay: 'archive', key: 'k1' });
  });

  it('should keep the address when no URL is given, and Next then leaves its router alone', () => {
    const h = nextLikeHistory();
    expect(safeWrite(h as unknown as History, 'replaceState', { beneath: 'k' })).toBe(true);
    expect(h.routerUpdates).toEqual([]);
    expect(readState(h.state)).toEqual({ beneath: 'k' });
  });

  it('should report a throwing History API as a failed write', () => {
    const throwing = {
      pushState() {
        throw new Error('SecurityError');
      },
      replaceState() {
        throw new Error('SecurityError');
      },
    };
    expect(safeWrite(throwing, 'pushState', null, '#event-psbt')).toBe(false);
  });

  it('should not own an entry without btc-history fields', () => {
    expect(ownsEntry(null, 'story')).toBe(false);
    expect(ownsEntry({ __NA: true }, 'story')).toBe(false);
  });

  it('should make distinct entry keys', () => {
    expect(newEntryKey()).not.toBe(newEntryKey());
  });
});

describe('managedByNext', () => {
  it('should tell Next-managed entries from the null entry an in-page link leaves', () => {
    const history = nextLikeHistory();
    expect(managedByNext(history.state)).toBe(true);
    history.followInPageLink();
    expect(managedByNext(history.state)).toBe(false);
    // Two writes in one tick on that entry: the marker write gets no __NA, so Back to it would reload in Next.
    safeWrite(history, 'replaceState', { beneath: 'k' });
    expect(managedByNext(history.state)).toBe(false);
    expect(managedByNext({ overlay: 'story' })).toBe(false);
    expect(managedByNext('x')).toBe(false);
  });
});
