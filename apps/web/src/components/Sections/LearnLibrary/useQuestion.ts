'use client';
/**
 * What a reader asks the Learn search stays in their browser (docs #412): in the page's own history entry, so a reload,
 * a visit and Back bring the same answer. It never stands in the address, because with the reader's consent Google
 * Analytics reports every change of the address, also one of its query. Only the form sent without scripts puts it
 * there; when scripts run after all, they move it into the entry before anything else reads the address.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useSearchParams } from 'next/navigation';
import { managedByNext } from '@/lib/btc-history/history';
import { readQuestion, writeQuestion, type Question } from '@/lib/learn/find';

const PAUSE_MS = 400;
const KEY = 'learnQuestion';
const NOTHING: Question = { q: '', topic: '', page: 1 };
/** The names the form sends. */
const OWN = ['q', 'topic', 'page', 'clear'];

/** The address without the question. Never the full one (5.864). */
const withoutQuestion = () => {
  const address = new URLSearchParams(window.location.search);
  OWN.forEach((name) => address.delete(name));
  const rest = address.toString();
  return window.location.pathname + (rest && `?${rest}`) + window.location.hash;
};
const entryText = () => (window.history.state as Record<string, unknown> | null)?.[KEY];
const inEntry = (): Question | null => {
  const text = entryText();
  return typeof text === 'string' ? readQuestion(new URLSearchParams(text)) : null;
};
/** With Next's own fields, or Back would load the page anew. False when the browser refuses: Safari does after too many writes. */
const intoEntry = (question: Question, url?: string): boolean => {
  try {
    window.history.replaceState(
      { ...window.history.state, [KEY]: writeQuestion(question) },
      '',
      url
    );
    return true;
  } catch {
    return false;
  }
};

export function useQuestion(form: RefObject<HTMLFormElement | null>) {
  const params = useSearchParams();
  const [question, setQuestion] = useState<Question>(() => readQuestion(params));
  const drawn = useRef(question);
  const wanted = useRef(question);
  const unwritten = useRef(false);
  const page = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const write = useCallback(() => {
    // After Back the entry may already belong to another page; after a jump inside the page Next does not know it yet
    // (JumpLinkHistory tells it, and would drop what is written before).
    if (
      !unwritten.current ||
      window.location.pathname !== page.current ||
      !managedByNext(window.history.state)
    )
      return;
    clearTimeout(timer.current);
    unwritten.current = !intoEntry(wanted.current);
  }, []);

  const writeSoon = useCallback(() => {
    unwritten.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(write, PAUSE_MS);
  }, [write]);

  const ask = useCallback(
    (next: Question) => {
      setQuestion(next);
      wanted.current = next;
      writeSoon();
    },
    [writeSoon]
  );

  /** Take over what the entry or the address asks. */
  const take = useCallback(() => {
    const address = new URLSearchParams(window.location.search);
    const asks = OWN.some((name) => address.has(name));
    const next = (asks ? null : inEntry()) ?? readQuestion(address);
    if (asks) intoEntry(next, withoutQuestion());
    clearTimeout(timer.current);
    unwritten.current = false;
    wanted.current = next;
    setQuestion(next);
  }, []);

  // Before the first paint with scripts. A word typed before they were ready is only in the field so far.
  useLayoutEffect(() => {
    page.current = window.location.pathname;
    const data = form.current ? new FormData(form.current) : null;
    const typed = readQuestion(
      new URLSearchParams({
        q: String(data?.get('q') ?? ''),
        topic: String(data?.get('topic') ?? ''),
      })
    );
    take();
    if (typed.q !== drawn.current.q || typed.topic !== drawn.current.topic) ask(typed);
  }, [ask, form, take]);

  useEffect(() => {
    if (!OWN.some((name) => params.has(name))) return;
    // A link to this page with a question of its own.
    const address = new URLSearchParams(window.location.search);
    if (OWN.some((name) => address.has(name))) take();
    // Next still knows the address with the question and could write it back. It listens once the page has started, and
    // takes over an address only from an entry without its own fields (it adds them again).
    const told = setTimeout(() => {
      if (window.location.pathname !== page.current) return;
      window.history.replaceState({ [KEY]: entryText() }, '', withoutQuestion());
    });
    return () => clearTimeout(told);
  }, [params, take]);

  useEffect(() => {
    const onBack = () => {
      if (window.location.pathname !== page.current) return;
      // A jump inside the page (the skip link) says "popstate" too: a new entry, the same question.
      if (managedByNext(window.history.state)) take();
      else writeSoon();
    };
    const onClick = (event: MouseEvent) => {
      write();
      // A link to this page itself ("Learn" in the menu) leads to its beginning; a jump inside the page does not.
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (
        link &&
        link.pathname === page.current &&
        !link.target &&
        !link.getAttribute('href')?.startsWith('#') &&
        !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      )
        ask(NOTHING);
    };
    window.addEventListener('popstate', onBack);
    window.addEventListener('click', onClick, true);
    window.addEventListener('pagehide', write);
    return () => {
      window.removeEventListener('popstate', onBack);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('pagehide', write);
      // Not written now: the entry already belongs to the next page.
      clearTimeout(timer.current);
    };
  }, [ask, take, write, writeSoon]);

  return { question, ask, write };
}
