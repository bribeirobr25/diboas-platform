'use client';
/**
 * The Learn search and the address belong together (docs #412): a reload, a copied link and Back bring the same answer.
 * Typing answers at once and rewrites the address after a pause, never adding a step to Back. The page's own answer
 * needs no server, so the address is written past the router, only as path and question (5.864: never a full address).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { safeWrite } from '@/lib/btc-history/history';
import { readQuestion, writeQuestion, type Question } from '@/lib/learn/find';

const PAUSE_MS = 400;

export function useQuestion() {
  const params = useSearchParams();
  const [question, setQuestion] = useState<Question>(() => readQuestion(params));
  /** What the address should say, and what it was last known to say. */
  const wanted = useRef(writeQuestion(question));
  const written = useRef(writeQuestion(question));
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const write = useCallback(() => {
    clearTimeout(timer.current);
    if (wanted.current === written.current) return;
    if (safeWrite(window.history, 'replaceState', null, location.pathname + wanted.current))
      written.current = wanted.current;
  }, []);

  const ask = useCallback(
    (next: Question) => {
      setQuestion(next);
      wanted.current = writeQuestion(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(write, PAUSE_MS);
    },
    [write]
  );

  // The address changed without us: Back, Forward, or the link to another page of results. `params` only says when:
  // it may still bring an older address of ours while the newest one is already in place.
  useEffect(() => {
    const there = readQuestion(new URLSearchParams(window.location.search));
    const text = writeQuestion(there);
    if (text === written.current) return;
    clearTimeout(timer.current);
    written.current = text;
    wanted.current = text;
    setQuestion(there);
  }, [params]);

  // Before a link is followed the address must be right, or Back would lose the last letters.
  useEffect(() => {
    window.addEventListener('click', write, true);
    window.addEventListener('pagehide', write);
    return () => {
      window.removeEventListener('click', write, true);
      window.removeEventListener('pagehide', write);
      // Not written now: the address already belongs to the next page.
      clearTimeout(timer.current);
    };
  }, [write]);

  return { question, ask, write };
}
