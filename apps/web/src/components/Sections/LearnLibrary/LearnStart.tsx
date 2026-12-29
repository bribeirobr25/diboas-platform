'use client';
import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale } from '@diboas/i18n/config';
import { analyticsService } from '@/lib/analytics';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { LESSON_EVENTS } from '@/lib/learn';
import type { LibraryEntry } from '@/lib/learn/find';
import { LEARN_START_PHOTO } from '@/lib/learn/startPhoto';
import { LearnAreas } from './LearnAreas';
import { LearnFinder } from './LearnFinder';
import { LearnViews } from './LearnViews';
import styles from './LearnLibrary.module.css';

interface LearnStartProps {
  title: string;
  intro: string;
  entries: readonly LibraryEntry[];
  enableAnalytics?: boolean;
}

/**
 * The Learn start page (docs #412, new look docs #456): a photo as wide as the window with the title and sentence, the
 * row of areas, one search over everything, and three areas.
 */
export function LearnStart({ title, intro, entries, enableAnalytics = true }: LearnStartProps) {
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
    <article className={styles.start}>
      <header className={styles.photoHead}>
        {/* Decorative: the title beside it says what the page is. The largest element of the page, so loaded first. */}
        <Image
          src={LEARN_START_PHOTO.file}
          alt=""
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          className={styles.photo}
        />
        <div className={styles.photoText}>
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
      </header>
      <div className={styles.page}>
        <LearnViews view="overview" />
        <SectionErrorBoundary sectionId="learn-library" sectionType="learn">
          <LearnFinder entries={entries}>
            <LearnAreas entries={entries} />
          </LearnFinder>
        </SectionErrorBoundary>
      </div>
    </article>
  );
}
