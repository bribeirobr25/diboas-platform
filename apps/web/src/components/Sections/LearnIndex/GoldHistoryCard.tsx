'use client';

import { useTranslation } from '@diboas/i18n/client';
import { ROUTES } from '@/config/routes';
import { StoryCard } from './StoryCard';

/**
 * The Learn hub's way into the gold timeline. Title and body are the page's own (`gold-history` page.*), copied into
 * `learn` so /learn does not load the timeline's catalogue; goldHistoryCard.test.tsx keeps the copies equal.
 */
export function GoldHistoryCard() {
  const intl = useTranslation();
  return (
    <StoryCard
      href={ROUTES.LEARN_GOLD_HISTORY}
      kicker={intl.formatMessage({ id: 'learn.goldHistory.kicker' })}
      title={intl.formatMessage({ id: 'learn.goldHistory.title' })}
      body={intl.formatMessage({ id: 'learn.goldHistory.body' })}
      cta={intl.formatMessage({ id: 'learn.goldHistory.cta' })}
    />
  );
}
