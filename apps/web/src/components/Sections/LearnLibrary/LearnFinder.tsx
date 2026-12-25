'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ArrowLeft, ArrowRight, LucideIcon } from '@/components/UI/LucideIcon';
import {
  findEntries,
  LIBRARY_TOPICS,
  offeredTopics,
  RESULTS_PER_PAGE,
  writeQuestion,
  type LibraryEntry,
  type LibraryTopic,
} from '@/lib/learn/find';
import { LearnCard } from './LearnCard';
import { useQuestion } from './useQuestion';
import styles from './LearnLibrary.module.css';

const SAY_AFTER_MS = 800;

interface LearnFinderProps {
  entries: readonly LibraryEntry[];
  /** The page's own address: a form sent without scripts and the page links lead there. */
  path: string;
  /** Shown above the search while nothing is asked. */
  above?: ReactNode;
  /**
   * Shown below it while nothing is asked, and again under a search without results. Without it all entries are the
   * answer to the empty question.
   */
  children?: ReactNode;
}

/**
 * Search and topic over the entries. A normal form: sent without scripts, the server answers with the same page and the
 * same results. It holds no personal data, so its words may stand in the address (gate NO-SCRIPT-1's one exception).
 */
export function LearnFinder({ entries, path, above, children }: LearnFinderProps) {
  const intl = useTranslation();
  const { question, ask, write } = useQuestion();
  const field = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const t = (key: string, values?: Record<string, number>) =>
    intl.formatMessage({ id: `learn-library.${key}` }, values);

  const topicNames = Object.fromEntries(
    LIBRARY_TOPICS.map((topic) => [topic, t(`topics.${topic}`)])
  ) as Record<LibraryTopic, string>;
  const asked = question.q.trim() !== '' || question.topic !== '';
  const answering = asked || !children;
  const found = answering ? findEntries(entries, question, topicNames, t('smallWords')) : [];
  const pages = Math.max(1, Math.ceil(found.length / RESULTS_PER_PAGE));
  const page = Math.min(question.page, pages);
  const shown = found.slice((page - 1) * RESULTS_PER_PAGE, page * RESULTS_PER_PAGE);
  const answer = found.length > 0 ? t('search.count', { count: found.length }) : t('search.none');

  // Said once the reader has stopped typing, not after every letter.
  const [said, setSaid] = useState('');
  const news = asked ? answer : '';
  useEffect(() => {
    const timer = setTimeout(() => setSaid(news), SAY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [news]);

  const pageLink = (to: number, label: string, icon: typeof ArrowLeft) => (
    <LocaleLink
      href={path + writeQuestion({ ...question, page: to })}
      aria-label={label}
      className={styles.turn}
      prefetch={false}
    >
      <LucideIcon icon={icon} size="md" />
    </LocaleLink>
  );

  return (
    <>
      {asked ? null : above}
      <form
        method="get"
        role="search"
        className={styles.finder}
        onSubmit={(event) => {
          event.preventDefault();
          write();
          heading.current?.focus();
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
            onChange={(event) => ask({ ...question, q: event.target.value, page: 1 })}
          />
        </label>
        <label>
          {t('search.topic')}
          <select
            className="select-base select-outline select-lg"
            name="topic"
            value={question.topic}
            onChange={(event) =>
              ask({ ...question, topic: event.target.value as LibraryTopic | '', page: 1 })
            }
          >
            <option value="">{t('search.allTopics')}</option>
            {offeredTopics(entries).map((topic) => (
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
                type="button"
                onClick={() => {
                  ask({ q: '', topic: '', page: 1 });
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
              {page > 1 ? pageLink(page - 1, t('pages.previous'), ArrowLeft) : null}
              <p>{t('pages.position', { current: page, total: pages })}</p>
              {page < pages ? pageLink(page + 1, t('pages.next'), ArrowRight) : null}
            </nav>
          ) : null}
        </section>
      ) : null}
      {found.length > 0 ? null : children}
    </>
  );
}
