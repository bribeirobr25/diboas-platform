'use client';

import { useEffect, useRef } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/config';
import { analyticsService } from '@/lib/analytics';
import { LESSON_EVENTS } from '@/lib/learn';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { TalkArcFactory } from '@/components/Sections/TalkArc';
import { BtcHistoryCard } from './BtcHistoryCard';
import { GoldHistoryCard } from './GoldHistoryCard';
import { LearnTools } from './LearnTools';
import { StoryCards } from './StoryCards';
import styles from './LearnIndex.module.css';

interface LearnIndexProps {
  enableAnalytics?: boolean;
}

/**
 * The Learn page (docs #393): a small library with three ways in — conversations, stories, tools.
 * Stories come before tools so that, on a phone, Bitcoin History is not below every card.
 */
export function LearnIndex({ enableAnalytics = true }: LearnIndexProps) {
  const intl = useTranslation();
  const locale: SupportedLocale = isValidLocale(intl.locale) ? intl.locale : 'en';

  const indexViewedRef = useRef(false);
  useEffect(() => {
    if (!enableAnalytics || indexViewedRef.current) return;
    indexViewedRef.current = true;
    analyticsService.track({
      name: LESSON_EVENTS.INDEX_VIEWED,
      parameters: { locale, timestamp: Date.now() },
    });
  }, [enableAnalytics, locale]);

  const t = (key: string) => intl.formatMessage({ id: `learn.${key}` });

  return (
    <article className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t('index.h1')}</h1>
        <p className={styles.intro}>{t('index.subhead')}</p>
        <ul className={styles.waysIn}>
          <li>
            <a href="#conversations">{t('redesign.conversations.title')}</a>
          </li>
          <li>
            <a href="#stories">{t('redesign.history.title')}</a>
          </li>
          <li>
            <a href="#tools">
              {intl.formatMessage({ id: 'common.navigation.landing.moneyTools' })}
            </a>
          </li>
        </ul>
      </header>

      <SectionErrorBoundary sectionId="learn-conversations" sectionType="learn">
        <section
          id="conversations"
          aria-labelledby="conversations-title"
          className={styles.section}
        >
          <h2 id="conversations-title" className={styles.sectionTitle}>
            {t('redesign.conversations.title')}
          </h2>
          <p className={styles.sectionIntro}>{t('redesign.conversations.intro')}</p>
          <TalkArcFactory enableAnalytics={enableAnalytics} />
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary sectionId="learn-stories" sectionType="learn">
        <section id="stories" aria-labelledby="stories-title" className={styles.section}>
          <h2 id="stories-title" className={styles.sectionTitle}>
            {t('redesign.history.title')}
          </h2>
          <p className={styles.sectionIntro}>{t('redesign.history.intro')}</p>
          <div className={styles.stories}>
            <BtcHistoryCard />
            <GoldHistoryCard />
            <StoryCards />
          </div>
        </section>
      </SectionErrorBoundary>

      <SectionErrorBoundary sectionId="learn-tools" sectionType="learn">
        <LearnTools />
      </SectionErrorBoundary>

      <p className={styles.footerLine}>{t('index.footerLine')}</p>
    </article>
  );
}
