'use client';

import { useTranslation } from '@diboas/i18n/client';
import { LESSON_SOURCES, type LessonSourceId } from '@/lib/learn';
import styles from './LessonThreeBeat.module.css';

/** "Sources and further reading": always visible, never behind a button (docs #393). */
export function LessonSources({ sources }: { sources: readonly LessonSourceId[] }) {
  const intl = useTranslation();

  return (
    <section aria-labelledby="talk-sources-title" className={styles.closing}>
      <h2 id="talk-sources-title" className={styles.closingTitle}>
        {intl.formatMessage({ id: 'learn.redesign.reading.sources' })}
      </h2>
      <p className={styles.sourceNote}>
        {intl.formatMessage({ id: 'learn.redesign.reading.sourceNote' })}
      </p>
      <ul className={styles.sources}>
        {sources.map((id) => (
          <li key={id}>
            <a href={LESSON_SOURCES[id]} hrefLang="en" target="_blank" rel="noopener noreferrer">
              {intl.formatMessage({ id: `learn.redesign.sourceLabels.${id}` })}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
