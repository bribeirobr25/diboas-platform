'use client';

import { useEffect } from 'react';
import { managedByNext, safeWrite } from '@/lib/btc-history/history';

/**
 * After a plain in-page link (a talk's part, a source's number, the skip link) the browser adds a history entry that
 * Next's router does not know, and Next ignores such an entry when the reader comes back to it: the address changed and
 * the other page stayed on screen (register 5.1176). Writing the entry once more, unchanged, lets the router add its
 * own state, so Back shows the page the address names. Only the fragment is written, never the full address (5.864).
 * `click` as well: a second tap on the same link replaces the entry, and Firefox sends no event for that. The check then
 * runs before the link that leaves the page is followed. The event of a jump may come only after such a click; it is then
 * passed over, or it would put the old address back over the new page.
 */
export function JumpLinkHistory() {
  useEffect(() => {
    let written: string | null = null;
    const adopt = () => {
      if (managedByNext(window.history.state)) return false;
      const { hash } = window.location;
      return safeWrite(window.history, 'replaceState', null, hash || '#');
    };
    const onClick = () => {
      if (adopt()) written = window.location.hash;
    };
    const onJump = () => {
      if (window.location.hash !== written) adopt();
      written = null;
    };
    window.addEventListener('hashchange', onJump);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('hashchange', onJump);
      window.removeEventListener('click', onClick, true);
    };
  }, []);

  return null;
}
