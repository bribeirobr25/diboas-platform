'use client';
import { useTranslation } from '@diboas/i18n/client';
import { TalkArcFactory } from '@/components/Sections/TalkArc';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import type { LibraryEntry } from '@/lib/learn/find';
import { LearnCard } from './LearnCard';
import { LearnHeader } from './LearnHeader';
import styles from './LearnLibrary.module.css';

interface LearnAreaProps {
  view: 'conversations' | 'stories';
  /** This area's entries only. */
  entries: readonly LibraryEntry[];
}

/** One area with everything in it, without a search: `library.test.ts` says when an area has outgrown that. */
export function LearnArea({ view, entries }: LearnAreaProps) {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn-library.${key}` });
  const list =
    view === 'conversations' ? (
      <TalkArcFactory />
    ) : (
      <div className={styles.cards}>
        {entries.map((entry) => (
          <LearnCard
            key={entry.id}
            entry={entry}
            cta={t(entry.id.endsWith('-history') ? 'featured.explore' : 'featured.read')}
            heading="h2"
          />
        ))}
      </div>
    );
  return (
    <article className={styles.page}>
      <LearnHeader view={view} title={t(`title.${view}`)} intro={t(`pageIntro.${view}`)} />
      <SectionErrorBoundary sectionId={`learn-${view}`} sectionType="learn">
        {list}
      </SectionErrorBoundary>
    </article>
  );
}
