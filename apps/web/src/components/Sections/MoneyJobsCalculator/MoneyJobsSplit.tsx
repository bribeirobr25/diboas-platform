'use client';

import { useTranslation } from '@diboas/i18n/client';
import type { MoneyJobsPersonalSplit } from '@/lib/money-jobs/personalSplit';
import styles from './MoneyJobsCalculator.module.css';

type Format = (amount: number) => string;

interface JobsBandProps {
  ideal: number;
  max: number;
  idealLabel: string;
  maximumLabel: string;
  fmt: Format;
}

export function JobsBand({ ideal, max, idealLabel, maximumLabel, fmt }: JobsBandProps) {
  const intl = useTranslation();
  const idealPct = max > 0 ? Math.round((ideal / max) * 100) : 0;
  return (
    <div className={styles.band}>
      <div className={styles.bandTrack} aria-hidden="true">
        <div className={styles.bandFillMax} style={{ width: '100%' }} />
        <div className={styles.bandFillIdeal} style={{ width: `${idealPct}%` }} />
      </div>
      <div className={styles.bandLegend}>
        <span>
          {idealLabel} <span className={styles.mono}>{fmt(ideal)}</span>
        </span>
        <span>
          {maximumLabel} <span className={styles.mono}>{fmt(max)}</span>
        </span>
      </div>
      {/* C2: the band explains its own gap */}
      <p className={styles.bandExplainer}>
        {intl.formatMessage({ id: 'tools-money-jobs.band.explainer' })}
      </p>
    </div>
  );
}

export function JobCard({
  label,
  value,
  meaning,
}: {
  label: string;
  value: string;
  meaning: string;
}) {
  return (
    <div className={styles.jobCard}>
      <p className={styles.jobLabel}>{label}</p>
      <p className={styles.jobValue}>{value}</p>
      <p className={styles.jobMeaning}>{meaning}</p>
    </div>
  );
}

interface PersonalSplitProps {
  split: MoneyJobsPersonalSplit;
  fmt: Format;
  /**
   * What each part means: the tool page and a talk say it in their own words. Without words for the emergency fund
   * its card is left out: no essentials, no target.
   */
  meaning: { essentials: string; working: string; emergencyFund: string | null };
  idealLabel: string;
  maximumLabel: string;
  /** Without the bar (the Practice app). */
  isShort?: boolean;
}

/**
 * Two-bucket model (D-M1): cards 1+2 are the buckets (Essentials + Working money = income); card 3 is working money's
 * FIRST job (Emergency Fund), not a third bucket.
 */
export function PersonalSplit({
  split,
  fmt,
  meaning,
  idealLabel,
  maximumLabel,
  isShort = false,
}: PersonalSplitProps) {
  const intl = useTranslation();
  const label = (job: keyof typeof meaning) =>
    intl.formatMessage({ id: `tools-money-jobs.jobs.${job}.label` });
  return (
    <>
      <div className={styles.jobsGrid}>
        <JobCard
          label={label('essentials')}
          value={fmt(split.essentials)}
          meaning={meaning.essentials}
        />
        <JobCard label={label('working')} value={fmt(split.working)} meaning={meaning.working} />
        {meaning.emergencyFund === null ? null : (
          <JobCard
            label={label('emergencyFund')}
            value={fmt(split.emergencyFundContribution)}
            meaning={meaning.emergencyFund}
          />
        )}
      </div>
      {isShort ? null : (
        <JobsBand
          ideal={split.workingForGoalsIdeal}
          max={split.workingForGoals}
          idealLabel={idealLabel}
          maximumLabel={maximumLabel}
          fmt={fmt}
        />
      )}
    </>
  );
}
