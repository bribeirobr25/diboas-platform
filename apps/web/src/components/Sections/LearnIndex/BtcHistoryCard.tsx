'use client';

import { useTranslation } from '@diboas/i18n/client';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ArrowRight } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import styles from './LearnIndex.module.css';

/**
 * The Learn hub's way into "Bitcoin: The Human Story" (P18 B3, D-A13). It is the
 * first card of "Stories through time", outside the seven talks (`learn.spec.ts` pins exactly
 * seven), so its title is an h3 under that section's h2. Title and body are the page's own
 * (`btc-history-ui` page.*), copied into `learn` so /learn does not load the
 * timeline's catalogues; `learnBtcHistoryCard.test.tsx` keeps the copies equal.
 * `prefetch={false}` as the live talk cards (W7: a destination, not a hop).
 */
export function BtcHistoryCard() {
  const intl = useTranslation();
  const t = (key: string) => intl.formatMessage({ id: `learn.bitcoinHistory.${key}` });

  return (
    <LocaleLink href={ROUTES.LEARN_BITCOIN_HISTORY} className={styles.moreCard} prefetch={false}>
      <span className={styles.moreKicker}>{t('kicker')}</span>
      <h3 className={styles.moreTitle}>{t('title')}</h3>
      <span className={styles.moreBody}>{t('body')}</span>
      <span className={styles.moreCta}>
        {t('cta')} <LucideIcon icon={ArrowRight} size="xs" />
      </span>
    </LocaleLink>
  );
}
