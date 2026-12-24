import { useEffect } from 'react';

/**
 * While a story is open the browser tab shows its title; the page's own title comes back afterwards.
 *
 * React writes the page's title when it takes over the page's head, which can be after a shared story link has opened its
 * story. The observer then keeps the new title as the one to come back to, and shows the story's again. After a client
 * navigation the next page owns the title.
 */
export function useStoryTitle(title: string | null) {
  useEffect(() => {
    if (title === null) return;
    const shown = `${title} | diBoaS`;
    let base = document.title;
    const show = () => {
      if (document.title === shown) return;
      base = document.title;
      document.title = shown;
    };
    show();
    const observer = new MutationObserver(show);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      if (document.title === shown) document.title = base;
    };
  }, [title]);
}
