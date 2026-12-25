'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from '@diboas/i18n/client';
import { ArrowLeft, ArrowRight, LucideIcon } from '@/components/UI/LucideIcon';
import {
  findEntries,
  LIBRARY_TOPICS,
  offeredTopics,
  RESULTS_PER_PAGE,
  type LibraryEntry,
  type LibraryTopic,
} from '@/lib/learn/find';
import { LearnCard } from './LearnCard';
import { useQuestion } from './useQuestion';
import styles from './LearnLibrary.module.css';

const SAY_AFTER_MS = 800;
const FORM_ID = 'learn-search';

interface LearnFinderProps {
  entries: readonly LibraryEntry[];
  /** Shown above the search. */
  above?: ReactNode;
  /**
   * Shown below it while nothing is asked, and again under a search without results. Without it all entries are the
   * answer to the empty question.
   */
  children?: ReactNode;
}

/**
 * Search and topic over the entries. A normal form: sent without scripts, the server answers with the same page and the
 * same results. It asks for no personal data (gate NO-SCRIPT-1's one exception); with scripts its words never stand in
 * the address (`useQuestion`).
 */
export function LearnFinder({ entries, above, children }: LearnFinderProps) {
  const intl = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  const { question: read, ask, write } = useQuestion(form);
  const field = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const t = (key: string, values?: Record<string, number>) =>
    intl.formatMessage({ id: `learn-library.${key}` }, values);

  const topicNames = Object.fromEntries(
    LIBRARY_TOPICS.map((topic) => [topic, t(`topics.${topic}`)])
  ) as Record<LibraryTopic, string>;
  const topics = offeredTopics(entries);
  const question = { ...read, topic: topics.find((topic) => topic === read.topic) ?? '' } as const;
  const asked = question.q.trim() !== '' || question.topic !== '';
  const answering = asked || !children;
  const found = answering ? findEntries(entries, question, topicNames, t('smallWords')) : [];
  const pages = Math.max(1, Math.ceil(found.length / RESULTS_PER_PAGE));
  const page = Math.min(question.page, pages);
  const shown = found.slice((page - 1) * RESULTS_PER_PAGE, page * RESULTS_PER_PAGE);
  const answer = found.length > 0 ? t('search.count', { count: found.length }) : t('search.none');

  // What stands above the form stays while the reader types, or the field would jump away under their finger. Only a
  // page that begins with an answer (the form sent without scripts) leaves it out.
  const [arrivedAsking] = useState(asked);

  // The answer to what the reader types must be seen: with the field low on the screen (or a phone's keyboard open) it
  // would appear below the edge. Only then the form moves up.
  const typing = useRef(false);
  useLayoutEffect(() => {
    if (!typing.current || !heading.current) return;
    typing.current = false;
    const view = window.visualViewport;
    const end = view ? view.offsetTop + view.height : window.innerHeight;
    if (heading.current.getBoundingClientRect().bottom > end)
      form.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [question.q, question.topic]);

  // Said once the reader has stopped typing, not after every letter.
  const [said, setSaid] = useState('');
  const news = asked ? answer : '';
  useEffect(() => {
    const timer = setTimeout(() => setSaid(news), SAY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [news]);

  // Scrolled by hand: Safari scrolls to a focused element only later, and now and then not at all.
  const leadToResults = () => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };

  // Buttons of the form, so they work without scripts too.
  const turn = (to: number, label: string, icon: typeof ArrowLeft) => (
    <button
      type="submit"
      form={FORM_ID}
      name="page"
      value={to}
      aria-label={label}
      className={styles.turn}
      onClick={(event) => {
        event.preventDefault();
        flushSync(() => ask({ ...question, page: to }));
        leadToResults();
      }}
    >
      <LucideIcon icon={icon} size="md" />
    </button>
  );

  return (
    <>
      {arrivedAsking && asked ? null : above}
      <form
        ref={form}
        id={FORM_ID}
        method="get"
        role="search"
        className={styles.finder}
        onSubmit={(event) => {
          event.preventDefault();
          write();
          leadToResults();
        }}
      >
        <label>
          {t('search.label')}
          <input
            ref={field}
            type="search"
            name="q"
            maxLength={80}
            autoComplete="off"
            enterKeyHint="search"
            value={question.q}
            onChange={(event) => {
              typing.current = true;
              ask({ ...question, q: event.target.value, page: 1 });
            }}
          />
        </label>
        <label>
          {t('search.topic')}
          <select
            className="select-base select-outline select-lg"
            name="topic"
            value={question.topic}
            onChange={(event) => {
              typing.current = true;
              ask({ ...question, topic: event.target.value as LibraryTopic | '', page: 1 });
            }}
          >
            <option value="">{t('search.allTopics')}</option>
            {topics.map((topic) => (
              <option key={topic} value={topic}>
                {topicNames[topic]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">{t('search.submit')}</button>
      </form>
      <p className="sr-only" role="status">
        {said}
      </p>
      {answering ? (
        <section className={styles.results} aria-labelledby="results-title">
          <div className={styles.resultsHead}>
            <h2 id="results-title" ref={heading} tabIndex={-1}>
              {t('search.results')}
            </h2>
            <p>{answer}</p>
            {asked ? (
              <button
                type="submit"
                form={FORM_ID}
                name="clear"
                value="1"
                onClick={(event) => {
                  event.preventDefault();
                  // First what this changes on the page, then to the field where it now is.
                  flushSync(() => ask({ q: '', topic: '', page: 1 }));
                  field.current?.focus();
                }}
              >
                {t('search.clear')}
              </button>
            ) : null}
          </div>
          <div className={styles.cards}>
            {shown.map((entry) => (
              <LearnCard key={entry.kind + entry.id} entry={entry} heading="h3" />
            ))}
          </div>
          {pages > 1 ? (
            <nav className={styles.pages} aria-label={t('search.results')}>
              {page > 1 ? turn(page - 1, t('pages.previous'), ArrowLeft) : null}
              <p>{t('pages.position', { current: page, total: pages })}</p>
              {page < pages ? turn(page + 1, t('pages.next'), ArrowRight) : null}
            </nav>
          ) : null}
        </section>
      ) : null}
      {found.length > 0 ? null : children}
    </>
  );
}
