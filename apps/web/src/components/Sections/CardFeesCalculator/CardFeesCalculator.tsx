'use client';

/**
 * Card Fee Savings Calculator (Tier-3 B2B tool, 6E.1).
 *
 * Math: `projectCardFeeSavings` from lib/business/cardFees.
 * v1 caveat surfaced verbatim per plan §6E.1: "Real savings depend on your
 * customer mix; this is an upper-bound estimate."
 */

import { useId, useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { useLocale } from '@/components/Providers';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import { useResultShare } from '@/hooks/useResultShare';
import { projectCardFeeSavings } from '@/lib/card-fees';
import { type SupportedLocale } from '@/lib/market-data';
import { formatCurrency, getCurrencyCode } from '@/lib/compound-interest';
import {
  CARD_FEES_DEFAULTS,
  CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS,
  exceedsSoftMaxWarning,
} from '@/lib/tools';
import { useControlledPercent } from '@/lib/tools/useControlledFields';
import { useControlledAmount } from '@/lib/tools/useTypedNumber';
import { ToolNumberField, ToolResults } from '@/components/Sections/ToolNumberField';
import { ResultMoment, type ResultMomentSupportingPoint } from '@/components/Sections/ResultMoment';
import styles from './CardFeesCalculator.module.css';

const AMOUNT_MAX = 1_000_000_000;

interface FormState {
  monthlyVolume: number;
  /** Stored as percent number (e.g., 2.9 for 2.9%) — converted to decimal at math time. */
  processorFeePct: number;
  avgTransactionAmount: number;
}

export function CardFeesCalculator() {
  const intl = useTranslation();
  const { locale } = useLocale();
  const baseId = useId();
  const localeKey = (locale ?? 'en') as SupportedLocale;

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-card-fees.${key}` }, values);
  const tShared = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-shared.${key}` }, values);

  const initial = useMemo<FormState>(
    () => ({
      monthlyVolume: CARD_FEES_DEFAULTS.monthlyVolume[localeKey],
      // `* 100` produces 2.9000000000000004 due to float precision; round to 2dp.
      processorFeePct: Math.round(CARD_FEES_DEFAULTS.processorFeeRate[localeKey] * 10000) / 100,
      avgTransactionAmount: CARD_FEES_DEFAULTS.avgTransactionAmount[localeKey],
    }),
    [localeKey]
  );
  const [form, setForm] = useState<FormState>(initial);
  const volume = useControlledAmount({
    value: form.monthlyVolume,
    min: 0,
    max: AMOUNT_MAX,
    locale: localeKey,
    onValue: (monthlyVolume) => setForm((prev) => ({ ...prev, monthlyVolume })),
  });
  const fee = useControlledPercent({
    value: form.processorFeePct,
    bounds: CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS,
    locale: localeKey,
    onValue: (processorFeePct) => setForm((prev) => ({ ...prev, processorFeePct })),
  });
  const average = useControlledAmount({
    value: form.avgTransactionAmount,
    min: 0,
    max: AMOUNT_MAX,
    locale: localeKey,
    onValue: (avgTransactionAmount) => setForm((prev) => ({ ...prev, avgTransactionAmount })),
  });
  const isWaiting = volume.isWaiting || fee.isWaiting || average.isWaiting;

  const result = useMemo(() => {
    if (form.monthlyVolume <= 0 || form.processorFeePct <= 0) return null;
    return projectCardFeeSavings(
      form.monthlyVolume,
      form.processorFeePct / 100,
      form.avgTransactionAmount > 0 ? form.avgTransactionAmount : undefined
    );
  }, [form]);

  // A16/O-1: open + compute analytics, uniform with the CalculatorDefault tools.
  useCalculatorAnalytics(
    'card-fees',
    localeKey,
    result && !isWaiting ? JSON.stringify(form) : null
  );

  // Result-moment share (Phase 3). B2B savings snapshot (no time axis → no
  // chart, no years). Hero = the annual savings. Hook is unconditional.
  const fmtMoney = (n: number) => formatCurrency(n, localeKey, { maximumFractionDigits: 0 });
  const savingsForShare = result?.annualSavingsWithDiboas ?? 0;
  const resultShare = useResultShare({
    toolKey: 'card-fees',
    value: savingsForShare,
    currency: getCurrencyCode(localeKey),
    locale: localeKey,
    shareText: t('resultMoment.shareText', { value: fmtMoney(savingsForShare) }),
    shareTitle: tShared('resultMoment.shareTitle'),
  });

  // C35: a soft warning below the field above 5% (it catches `29` typed for `2.9`).
  const showFeeWarning =
    !fee.isWaiting &&
    exceedsSoftMaxWarning(form.processorFeePct, CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS);

  return (
    <div className={styles.calculator}>
      <div className={styles.inputsRow}>
        <ToolNumberField
          id={`${baseId}-volume`}
          label={t('inputs.monthlyVolumeLabel')}
          number={volume}
          classes={styles}
          help={t('inputs.monthlyVolumeHelp')}
        />
        <ToolNumberField
          id={`${baseId}-fee`}
          label={t('inputs.processorFeeLabel')}
          number={fee}
          classes={styles}
          help={t('inputs.processorFeeHelp')}
          describedBy={showFeeWarning ? `${baseId}-fee-warning` : undefined}
        >
          {showFeeWarning && (
            <span
              id={`${baseId}-fee-warning`}
              className={styles.warning}
              role="status"
              aria-live="polite"
            >
              {t('warnings.feeTooHigh')}
            </span>
          )}
        </ToolNumberField>
        <ToolNumberField
          id={`${baseId}-avg`}
          label={t('inputs.avgTxLabel')}
          number={average}
          classes={styles}
          help={t('inputs.avgTxHelp')}
        />
      </div>

      <ToolResults isWaiting={isWaiting}>
        {result &&
          (() => {
            // The hero (annualSavingsWithDiboas) is the annual processor fee NET of
            // diBoaS's own 0.48% movement fee (A3, 2026-07-13) — so it no longer
            // equals the gross annual fee. We show the monthly fee + per-transaction
            // fee as relatable fee context; the gross annual fee is intentionally not
            // surfaced as a supporting point (it would read as a second, larger
            // "savings" figure and muddy the net hero). The net framing is spelled
            // out in the caveat disclaimer.
            const points: ResultMomentSupportingPoint[] = [
              {
                id: 'monthly-fee',
                label: t('output.monthlyFee'),
                value: fmtMoney(result.monthlyFeePaid),
                variant: 'muted',
              },
            ];
            if (result.perTransactionFee != null) {
              points.push({
                id: 'per-tx',
                label: t('output.perTxLabel'),
                value: formatCurrency(result.perTransactionFee, localeKey, {
                  maximumFractionDigits: 2,
                }),
                variant: 'muted',
              });
            }

            return (
              <ResultMoment
                eyebrow={t('resultMoment.eyebrow')}
                headlineValue={result.annualSavingsWithDiboas}
                headlineFormatter={fmtMoney}
                headlineCaption={t('output.annualSavings')}
                supportingPoints={points}
                disclaimer={t('output.caveat')}
                cta={{
                  headline: tShared('resultMoment.ctaHeadline'),
                  body: tShared('resultMoment.ctaBody'),
                  label: tShared('resultMoment.ctaLabel'),
                  href: '/business#waitlist',
                  toolSlug: 'card-fees',
                }}
                share={{
                  onShare: resultShare.share,
                  label: tShared('resultMoment.shareButton'),
                  copiedLabel: tShared('resultMoment.shareCopied'),
                  copied: resultShare.copied,
                }}
              />
            );
          })()}
      </ToolResults>
    </div>
  );
}

export default CardFeesCalculator;
