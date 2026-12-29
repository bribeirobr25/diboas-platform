/**
 * The result as a lesson or the Practice app shows it (docs #415, plan P28): what rising prices do
 * to an amount, and nothing about investing. Two equal cards, the assumptions in plain sight.
 */
import { useTranslation } from '@diboas/i18n/client';
import { formatPercent } from '@/lib/compound-interest';
import type { InflationImpactForwardResult } from '@/lib/inflation-impact';
import { INFLATION_RATES_MONTH } from '@/lib/market-data/constants';
import type { SupportedLocale } from '@/lib/market-data';
import styles from './InflationImpactCalculator.module.css';

interface ContextualResultProps {
  amount: number;
  years: number;
  /** `null` for an amount of nothing. */
  result: InflationImpactForwardResult | null;
  locale: SupportedLocale;
  country: SupportedLocale;
  money: (value: number) => string;
}

/** "April 2026", as the page's language writes it. */
const ratesMonth = (locale: SupportedLocale) =>
  new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${INFLATION_RATES_MONTH}-01T00:00:00Z`)
  );

export function ContextualResult({
  amount,
  years,
  result,
  locale,
  country,
  money,
}: ContextualResultProps) {
  const intl = useTranslation();
  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-inflation-impact.${key}` }, values);
  const values = { amount: money(amount), years };
  const card = (label: string, value: number, note: string) => (
    <div className={styles.contextualCard}>
      <p className={styles.contextualLabel}>{label}</p>
      <p className={styles.contextualValue}>{money(value)}</p>
      <p className={styles.contextualNote}>{note}</p>
    </div>
  );

  return (
    <div className={styles.contextual}>
      {/* Only the results are announced, not the notes, on every change. */}
      <div className={styles.resultsGrid} role="status">
        {result ? (
          <>
            {card(
              t('contextual.priceLabel', values),
              result.futurePrice,
              t('contextual.priceNote', values)
            )}
            {card(
              t('contextual.valueLabel', values),
              result.cashValueReal,
              t('contextual.valueNote')
            )}
          </>
        ) : null}
      </div>
      {result ? (
        <>
          <p className={styles.contextualLabel}>{t('contextual.assumptionsTitle')}</p>
          <ul className={styles.contextualNotes}>
            <li>
              {t(result.usesAverageRate ? 'contextual.rateAverage' : 'contextual.rateRecent', {
                rate: formatPercent(result.inflationRate * 100, locale),
                place: t('contextual.place', { country }),
                month: ratesMonth(locale),
              })}
            </li>
            <li>{t('contextual.constantNote')}</li>
            <li>{t('contextual.rateNote')}</li>
          </ul>
        </>
      ) : null}
      <p className={styles.contextualNote}>{t('contextual.disclaimer')}</p>
    </div>
  );
}
