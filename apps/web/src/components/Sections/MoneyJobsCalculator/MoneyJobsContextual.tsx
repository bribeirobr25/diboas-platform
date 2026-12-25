'use client';

/**
 * Money Jobs inside a talk (docs #415): the free personal split in neutral words. No business
 * side, sign-up form, sharing, statistics or cost of waiting, and nothing that stands behind the form of the tool
 * page: it reads `personalSplit`, never the barrel, which brings those calculations along. It needs no market data.
 */

import { useTranslation } from '@diboas/i18n/client';
import type { SupportedLocale } from '@diboas/i18n/config';
import { useLocale } from '@/components/Providers';
import { formatCurrency } from '@/lib/compound-interest';
import { splitPersonalMonth } from '@/lib/money-jobs/personalSplit';
import { PersonalInputs, usePersonalMonth } from './MoneyJobsFields';
import { PersonalSplit } from './MoneyJobsSplit';
import styles from './MoneyJobsCalculator.module.css';

/** `isShort` is the Practice app's form beside a 10% rule: other shares of an income would read as advice there. */
export function MoneyJobsContextual({ isShort = false }: { isShort?: boolean }) {
  const intl = useTranslation();
  const { locale } = useLocale();
  const localeKey = (locale ?? 'en') as SupportedLocale;
  const month = usePersonalMonth(localeKey);
  const split = splitPersonalMonth(month.input);

  const t = (key: string, values?: Record<string, string>) =>
    intl.formatMessage({ id: `tools-money-jobs.${key}` }, values);
  const fmt = (amount: number) => formatCurrency(amount, localeKey, { maximumFractionDigits: 0 });
  const emergencyFundWords =
    !split ||
    split.emergencyFundTarget <= 0 ||
    (isShort && Math.round(split.emergencyFundContribution) === 0)
      ? null
      : split.emergencyFundCurrent >= split.emergencyFundTarget
        ? t('contextual.emergencyFundFull')
        : t('contextual.emergencyFund', {
            target: fmt(split.emergencyFundTarget),
            current: fmt(split.emergencyFundCurrent),
          });

  return (
    <div className={styles.calculator}>
      <PersonalInputs month={month} />
      {split ? (
        <div className={`${styles.results} ${month.isWaiting ? styles.waiting : ''}`}>
          {/* Only the result is announced on a change, not every explanation below it. */}
          <div role="status">
            {split.dignityState ? (
              // F3: nothing is left over. No split, and no next step to take either.
              <div className={styles.stateCard}>
                <p className={styles.stateHeadline}>{t('dignity.headline')}</p>
                <p className={styles.stateBody}>{t('dignity.body')}</p>
              </div>
            ) : (
              <div className={styles.headlineBlock}>
                <p className={styles.headlineKicker}>{t('headline.kicker')}</p>
                <p className={styles.headline}>
                  {intl.formatMessage(
                    { id: 'tools-money-jobs.contextual.headline' },
                    {
                      amount: (
                        <span key="amount" className={styles.headlineValue}>
                          {fmt(split.joblessMoney)}
                        </span>
                      ),
                    }
                  )}
                </p>
                {/* Savings change the reserve and not the headline: heard too. */}
                {emergencyFundWords === null ? null : (
                  <p className="sr-only">
                    {`${t('jobs.emergencyFund.label')}: ${fmt(split.emergencyFundContribution)}`}
                  </p>
                )}
              </div>
            )}
          </div>
          {split.dignityState ? null : (
            <PersonalSplit
              split={split}
              fmt={fmt}
              meaning={{
                essentials: t('contextual.essentials'),
                working: t('contextual.working'),
                emergencyFund: emergencyFundWords,
              }}
              idealLabel={t('contextual.modelled')}
              maximumLabel={t('contextual.maximum')}
              isShort={isShort}
            />
          )}
          <p className={styles.freeDisclaimer}>{t('disclaimer')}</p>
        </div>
      ) : null}
    </div>
  );
}
