import { FormattedMessage, useIntl } from 'react-intl';
import { useFormatters } from '@/hooks/useFormatters';
import type { LedgerState } from '@diboas/banking';
import type { goalPlan } from '@/view/goalPlan';
import styles from './GoalPlanReview.module.css';

export function GoalPlanReview({
  plan,
  currency,
  months,
  onApply,
}: {
  plan: NonNullable<ReturnType<typeof goalPlan>>;
  currency: LedgerState['currency'];
  months: number;
  onApply: () => void;
}) {
  const intl = useIntl();
  const { money, percent: formatPercent } = useFormatters(currency);
  const end = plan.completion;
  const now = new Date();
  const early = end !== null && end > 0 && end < months;
  const percent = formatPercent(plan.ratio, { maximumFractionDigits: 2 });
  const x = early ? (300 * end) / months : 300;
  const line = 'M 0 ' + (60 - 56 * plan.start) + ' L ' + x + ' ' + (60 - 56 * plan.ratio) + ' H300';
  return (
    <section className={styles.plan} aria-live="polite">
      <span>
        <FormattedMessage id="goalNew.estimate" values={{ months }} />
      </span>
      <strong>
        {money(plan.projected)} · {percent}
      </strong>
      <svg viewBox="0 0 300 64" aria-hidden="true">
        <path d="M0 4H300" stroke="currentColor" strokeDasharray="4 4" />
        <path d={line + ' V64 H0 Z'} fill="currentColor" opacity=".12" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <FormattedMessage
        id="goalNew.breakdown"
        values={{ sum: money(plan.sum), gap: money(plan.gap) }}
      />
      {plan.ratio < 1 ? (
        <button type="button" onClick={onApply}>
          <FormattedMessage id="goalNew.apply" values={{ amount: money(plan.needed) }} />
        </button>
      ) : early ? (
        <FormattedMessage
          id="goalNew.early"
          values={{
            date: intl.formatDate(new Date(now.getFullYear(), now.getMonth() + end, 1), {
              month: 'long',
              year: 'numeric',
            }),
          }}
        />
      ) : (
        <FormattedMessage id={end === 0 ? 'goalNew.covered' : 'goalNew.onTime'} />
      )}
    </section>
  );
}
