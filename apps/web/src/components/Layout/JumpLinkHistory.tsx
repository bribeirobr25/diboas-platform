'use client';

import { useEffect } from 'react';
import { managedByNext, safeWrite } from '@/lib/btc-history/history';

/**
 * After a plain in-page link (a talk's part, a source's number, the skip link) the browser adds a history entry that
 * Next's router does not know, and Next ignores such an entry when the reader comes back to it: the address changed and
 * the other page stayed on screen (register 5.1176). Writing the entry once more, unchanged, lets the router add its
 * own state, so Back shows the page the address names. Only the fragment is written, never the full address (5.864).
 * `click` as well: a second tap on the same link replaces the entry, and Firefox sends no event for that. The check then
 * runs before the link that leaves the page is followed.
 */
export function JumpLinkHistory() {
  useEffect(() => {
    const adopt = () => {
      if (!managedByNext(window.history.state))
        safeWrite(window.history, 'replaceState', null, window.location.hash || '#');
    };
    window.addEventListener('hashchange', adopt);
    window.addEventListener('click', adopt, true);
    return () => {
      window.removeEventListener('hashchange', adopt);
      window.removeEventListener('click', adopt, true);
    };
  }, []);

  return null;
}
