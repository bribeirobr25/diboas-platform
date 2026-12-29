'use client';

import { useTranslation } from '@diboas/i18n/client';
import { LESSON_SOURCES, type LessonSourceId } from '@/lib/learn';
import { Disclosure } from '@/components/UI/Disclosure';
import styles from './LessonThreeBeat.module.css';

/** "Sources and further reading": folded at first, all of it printed (docs #456, LUX-04). */
export function LessonSources({ sources }: { sources: readonly LessonSourceId[] }) {
  const intl = useTranslation();

  return (
    <Disclosure
      id="talk-sources-title"
      title={intl.formatMessage({ id: 'learn.redesign.reading.sources' })}
    >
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
    </Disclosure>
  );
}
