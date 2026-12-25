'use client';

/**
 * Currency Depreciation inside a story (docs #415): the forward example in neutral words, three equal cards measured
 * alike. No sharing, statistics, Practice button or view of past years; those stay on the tool page.
 */
import { useTranslation } from '@diboas/i18n/client';
import type { SupportedLocale } from '@diboas/i18n/config';
import { useLocale } from '@/components/Providers';
import {
  ExampleLead,
  ExampleNote,
  ToolExample,
  type ExampleCard,
} from '@/components/Sections/ToolExample';
import { formatCurrency, formatPercent } from '@/lib/compound-interest';
import {
  compareInDollars,
  CURRENCY_DEPRECIATION_SCENARIO_USD_PERCENT,
} from '@/lib/currency-depreciation';
import { CURRENCY_BUCKET } from '@/lib/currency-depreciation/buckets';
import { marketDataService } from '@/lib/market-data';
import { CurrencyFields, homeCurrency, useCurrencyFields } from './CurrencyFields';
import styles from './CurrencyDepreciationCalculator.module.css';

export function CurrencyDepreciationContextual() {
  const intl = useTranslation();
  const { locale } = useLocale();
  const localeKey = (locale ?? 'en') as SupportedLocale;
  const home = homeCurrency(localeKey);
  // With the dollar itself there is no exchange rate to show.
  const fields = useCurrencyFields(localeKey, home === 'USD' ? 'EUR' : home);
  const { input, currency, amount, years } = fields;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-currency-depreciation.${key}` }, values);
  const shared = (key: string) => intl.formatMessage({ id: `tools-shared.contextual.${key}` });
  const money = (value: number) =>
    formatCurrency(value, localeKey, { currency, maximumFractionDigits: 0 });
  const percent = (value: number) => formatPercent(value, localeKey);

  // An emptied field asks for an amount, like Asset History; one being typed does not yet.
  const isEmpty = currency !== 'USD' && amount.value <= 0 && !amount.isOpen && !amount.isInvalid;
  const result = currency === 'USD' ? null : compareInDollars(input, marketDataService.getSync());
  const cards: ExampleCard[] = result
    ? [
        {
          id: 'cash',
          label: t('output.cashLabel'),
          value: money(result.cash),
          note: t('contextual.cashNote', {
            currency,
            // The change of the dollar's price in this currency: below zero, the currency rises.
            move: result.depreciation > 0 ? 'up' : result.depreciation < 0 ? 'down' : 'flat',
            rate: percent(Math.abs(result.depreciation) * 100),
          }),
        },
        ...(result.bank === null || result.bankRatePercent === null
          ? []
          : [
              {
                id: 'bank',
                label: t('contextual.bankLabel'),
                value: money(result.bank),
                note: t('contextual.bankNote', { rate: percent(result.bankRatePercent) }),
              },
            ]),
        {
          id: 'dollar',
          label: t('contextual.dollarLabel'),
          value: money(result.dollar),
          note: t('contextual.dollarNote', {
            rate: percent(CURRENCY_DEPRECIATION_SCENARIO_USD_PERCENT),
          }),
        },
      ]
    : [];

  return (
    <div className={`${styles.calculator} ${styles.contextual}`}>
      <CurrencyFields
        fields={fields}
        amountLabel={t('inputs.amountLabel', { currency })}
        currencyHelp={shared('followsChoice')}
      />
      {currency === 'USD' ? <ExampleNote>{t('contextual.usd')}</ExampleNote> : null}
      <div role="status" className={styles.message}>
        {isEmpty ? <ExampleNote>{t('contextual.empty')}</ExampleNote> : null}
      </div>
      {result && !amount.isInvalid ? (
        <div className={amount.isOpen || years.isOpen ? styles.outputWaiting : undefined}>
          <ToolExample
            lead={
              <>
                <ExampleLead>{t('contextual.heading', { count: cards.length })}</ExampleLead>
                <ExampleNote>{t('contextual.measure', { currency })}</ExampleNote>
              </>
            }
            cards={cards}
            notes={[
              CURRENCY_BUCKET[currency] === 'peg'
                ? t('output.depSourcePeg', { currency })
                : t('output.depSourceForward'),
              shared('compound.rateNote'),
              shared('compound.costNote'),
              ...(result.depreciation === 0
                ? []
                : [t('contextual.differs', { count: cards.length })]),
              shared('compound.disclaimer'),
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}
