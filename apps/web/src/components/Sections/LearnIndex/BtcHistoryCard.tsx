'use client';

import { useTranslation } from '@diboas/i18n/client';
import { ROUTES } from '@/config/routes';
import { StoryCard } from './StoryCard';

/**
 * The Learn hub's way into "Bitcoin: The Human Story" (P18 B3, D-A13). It is the
 * first card of "Stories through time", outside the seven talks (`learn.spec.ts` pins exactly
 * seven). Title and body are the page's own
 * (`btc-history-ui` page.*), copied into `learn` so /learn does not load the
 * timeline's catalogues; `learnBtcHistoryCard.test.tsx` keeps the copies equal.
 */
export function BtcHistoryCard() {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn.bitcoinHistory.${key}` });

  return (
    <StoryCard
      href={ROUTES.LEARN_BITCOIN_HISTORY}
      kicker={t('kicker')}
      title={t('title')}
      body={t('body')}
      cta={t('cta')}
    />
  );
}
