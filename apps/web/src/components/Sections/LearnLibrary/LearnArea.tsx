'use client';
import { useTranslation } from '@diboas/i18n/client';
import { TalkArcFactory } from '@/components/Sections/TalkArc';
import { ROUTES } from '@/config/routes';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { RESULTS_PER_PAGE, type LibraryEntry } from '@/lib/learn/find';
import { LearnCard } from './LearnCard';
import { LearnFinder } from './LearnFinder';
import { LearnHeader } from './LearnHeader';
import styles from './LearnLibrary.module.css';

interface LearnAreaProps {
  view: 'conversations' | 'stories';
  /** This area's entries only. */
  entries: readonly LibraryEntry[];
}

/** One area with everything in it. The stories get a search of their own once they are more than one page of results. */
export function LearnArea({ view, entries }: LearnAreaProps) {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn-library.${key}` });
  const list =
    view === 'conversations' ? (
      <TalkArcFactory />
    ) : entries.length > RESULTS_PER_PAGE ? (
      <LearnFinder entries={entries} path={ROUTES.LEARN_STORIES} />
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
