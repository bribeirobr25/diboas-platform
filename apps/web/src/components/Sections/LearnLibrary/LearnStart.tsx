'use client';
import { useEffect, useRef } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale } from '@diboas/i18n/config';
import { ROUTES } from '@/config/routes';
import { analyticsService } from '@/lib/analytics';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { LESSON_EVENTS } from '@/lib/learn';
import type { LibraryEntry } from '@/lib/learn/find';
import type { FeaturedStory } from '@/lib/learn/libraryTexts';
import { LearnAreas } from './LearnAreas';
import { LearnFeatured } from './LearnFeatured';
import { LearnFinder } from './LearnFinder';
import { LearnHeader } from './LearnHeader';
import styles from './LearnLibrary.module.css';

interface LearnStartProps {
  title: string;
  intro: string;
  entries: readonly LibraryEntry[];
  featured: readonly FeaturedStory[];
  enableAnalytics?: boolean;
}

/** The Learn start page (docs #412): featured stories, one search over everything, and three areas. */
export function LearnStart({
  title,
  intro,
  entries,
  featured,
  enableAnalytics = true,
}: LearnStartProps) {
  const { locale: given } = useTranslation();
  const locale = isValidLocale(given) ? given : 'en';
  const seen = useRef(false);
  useEffect(() => {
    if (!enableAnalytics || seen.current) return;
    seen.current = true;
    analyticsService.track({
      name: LESSON_EVENTS.INDEX_VIEWED,
      parameters: { locale, timestamp: Date.now() },
    });
  }, [enableAnalytics, locale]);

  return (
    <article className={styles.page}>
      <LearnHeader view="overview" title={title} intro={intro} />
      <SectionErrorBoundary sectionId="learn-library" sectionType="learn">
        <LearnFinder
          entries={entries}
          path={ROUTES.LEARN}
          above={<LearnFeatured entries={entries} featured={featured} />}
        >
          <LearnAreas entries={entries} />
        </LearnFinder>
      </SectionErrorBoundary>
    </article>
  );
}
