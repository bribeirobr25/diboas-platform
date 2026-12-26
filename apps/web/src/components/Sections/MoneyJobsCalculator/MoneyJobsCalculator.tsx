'use client';

/**
 * Money Jobs — tool #11, the /tools entry point (NEW_TOOL_PROPOSAL.md §5/§7).
 *
 * Thin client renderer over the lib/money-jobs engines. Instant compute on
 * input (no button); the free summary is complete on its own (headline +
 * cost line + two-bucket split: Essentials + Working money, with the
 * Emergency Fund as working money's first job); the gate below unlocks plan +
 * projections (decision 8). Dignity state (F3) and B2B runway mode (decision
 * 9) are first-class paths that suppress the sell.
 *
 * Build conditions honored (CLO C1–C5 + UX-governance A1–A4):
 *  A1 essentials = number field + dual-bound slider · A2 mode pills =
 *  shared SegmentedControl · A3 gate CTA is the single primary action
 *  pre-unlock (share renders as a quiet secondary) · C2 the ideal◄►max
 *  band carries its slack explainer · C3 the tool disclaimer renders on
 *  the free surface · C4 Conservative leads the gated projections · C1
 *  the BR dollar line is gated and carries the hedge sentence beside it.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import type { SupportedLocale } from '@diboas/i18n/config';
import { useLocale } from '@/components/Providers';
import { SegmentedControl } from '@/components/UI';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import { useResultShare } from '@/hooks/useResultShare';
import { marketDataService, LOCALE_CURRENCY } from '@/lib/market-data';
import { formatCurrency, formatNumber } from '@/lib/compound-interest';
import { calculateCompoundProjectionHedged } from '@/lib/compound-interest/calculatorHedged';
import {
  MONEY_JOBS_COST_LINE_YEARS,
  calculateMoneyJobsPersonal,
  calculateMoneyJobsBusiness,
  calculateMoneyJobsPersonalPlan,
  calculateMoneyJobsBusinessPlan,
} from '@/lib/money-jobs';
import {
  MONEY_JOBS_DEFAULTS,
  MONEY_JOBS_REVENUE_BOUNDS,
  MONEY_JOBS_BURN_BOUNDS,
  MONEY_JOBS_CASH_BOUNDS,
} from '@/lib/tools';
import { useControlledAmount } from '@/lib/tools/useTypedNumber';
import { AmountField, PersonalInputs, usePersonalMonth } from './MoneyJobsFields';
import { MoneyJobsGate, type GateLine } from './MoneyJobsGate';
import { JobCard, JobsBand, PersonalSplit } from './MoneyJobsSplit';
import styles from './MoneyJobsCalculator.module.css';
import { isHedgedCurrency } from '@/lib/market-data/formulas/hedgePredicate';

type Mode = 'personal' | 'business';

interface MoneyJobsCalculatorProps {
  /** Decision 6: page passes 'business' for ?for=business / b2b UTM arrivals. */
  initialMode?: Mode;
}

export function MoneyJobsCalculator({ initialMode = 'personal' }: MoneyJobsCalculatorProps) {
  const intl = useTranslation();
  const { locale } = useLocale();

  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-money-jobs.${key}` }, values);
  const tShared = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-shared.${key}` }, values);

  const localeKey = (locale ?? 'en') as SupportedLocale;
  const fmt = (v: number) => formatCurrency(v, localeKey, { maximumFractionDigits: 0 });
  const months = (count: number) =>
    formatNumber(count, localeKey, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // The projection table always comes from the hedged engine, which hedges every non-USD
  // locale; the plan's own `hedged` is false on its early exits (fund already funded), so it
  // cannot gate the table's marker (W-B audit 2026-11-12).
  const hedgedLocale = isHedgedCurrency(LOCALE_CURRENCY[localeKey]);

  const [mode, setMode] = useState<Mode>(initialMode);

  const month = usePersonalMonth(localeKey);

  // ---- B2B state.
  const [revenue, setRevenue] = useState<number>(
    MONEY_JOBS_DEFAULTS.business.monthlyRevenue[localeKey]
  );
  const [burn, setBurn] = useState<number>(MONEY_JOBS_DEFAULTS.business.monthlyBurn[localeKey]);
  const [cash, setCash] = useState<number>(MONEY_JOBS_DEFAULTS.business.cashOnHand[localeKey]);

  const revenueField = useControlledAmount({
    ...MONEY_JOBS_REVENUE_BOUNDS,
    value: revenue,
    locale: localeKey,
    onValue: setRevenue,
  });
  const burnField = useControlledAmount({
    ...MONEY_JOBS_BURN_BOUNDS,
    value: burn,
    locale: localeKey,
    onValue: setBurn,
  });
  const cashField = useControlledAmount({
    ...MONEY_JOBS_CASH_BOUNDS,
    value: cash,
    locale: localeKey,
    onValue: setCash,
  });
  // A half-typed amount has no result: the last one stays hidden and keeps its place.
  const isWaiting =
    mode === 'personal'
      ? month.isWaiting
      : revenueField.isWaiting || burnField.isWaiting || cashField.isWaiting;
  const results = `${styles.results} ${isWaiting ? styles.waiting : ''}`;

  const [unlocked, setUnlocked] = useState(false);

  const snapshot = marketDataService.getSync();

  const { monthlyIncome, monthlyEssentials, currentSavings } = month.input;
  const personal = useMemo(
    () =>
      mode === 'personal'
        ? calculateMoneyJobsPersonal(
            { monthlyIncome, monthlyEssentials, currentSavings, locale: localeKey },
            snapshot
          )
        : null,
    [mode, monthlyIncome, monthlyEssentials, currentSavings, localeKey, snapshot]
  );

  const business = useMemo(
    () =>
      mode === 'business'
        ? calculateMoneyJobsBusiness(
            { monthlyRevenue: revenue, monthlyBurn: burn, cashOnHand: cash, locale: localeKey },
            snapshot
          )
        : null,
    [mode, revenue, burn, cash, localeKey, snapshot]
  );

  const personalPlan = useMemo(
    () =>
      unlocked && personal && !personal.dignityState
        ? calculateMoneyJobsPersonalPlan(personal, snapshot)
        : null,
    [unlocked, personal, snapshot]
  );

  // Also before signing up: the box names the comparison only where the plan then shows it.
  const idleComparison = useMemo(() => {
    const comparison =
      business && calculateMoneyJobsBusinessPlan(business, snapshot).idleComparison;
    // As shown, without cents: never "0 more".
    return comparison && Math.round(comparison.difference) > 0 ? comparison : null;
  }, [business, snapshot]);

  // Gated working-money projections (hedged engine returns all three canonical
  // scenarios; C4: Conservative renders first with the lead emphasis).
  const projections = useMemo(() => {
    if (!unlocked || mode !== 'personal' || !personal || personal.dignityState) return null;
    if (personal.workingForGoalsIdeal <= 0) return null;
    try {
      const out = calculateCompoundProjectionHedged({
        amount: Math.round(personal.workingForGoalsIdeal),
        cadence: 'monthly',
        years: 10,
        locale: localeKey,
      });
      const order = ['conservative', 'historical', 'optimistic'] as const;
      return order.map((scenario) => {
        const series = out.series.find((s) => s.scenario === scenario);
        return {
          scenario,
          fiveYear: series?.yearlyValues[5] ?? 0,
          tenYear: series?.finalValue ?? 0,
        };
      });
    } catch {
      return null;
    }
  }, [unlocked, mode, personal, localeKey]);

  useCalculatorAnalytics(
    'money-jobs',
    localeKey,
    personal || business ? JSON.stringify({ mode, ...month.input, revenue, burn, cash }) : null
  );

  const headlineValue =
    mode === 'personal' ? (personal?.joblessMoney ?? 0) : (business?.idleExcess ?? 0);
  const { share, copied } = useResultShare({
    toolKey: 'money-jobs',
    value: Math.round(headlineValue),
    currency: LOCALE_CURRENCY[localeKey],
    years: 0,
    locale: localeKey,
    tone: 'neutral',
    shareText: t('share.text', { value: fmt(headlineValue) }),
    shareTitle: t('share.title'),
    enabled: headlineValue > 0,
  });

  // One form for both sides: the key keeps the typed address, and the answer after signing up, when the side changes.
  const gate = (brings: readonly GateLine[]) => (
    <MoneyJobsGate
      key="gate"
      brings={brings}
      unlocked={unlocked}
      onUnlocked={() => setUnlocked(true)}
    />
  );

  // Without essentials there is no target, so nothing to fill (as in the talks).
  const hasTarget = (personal?.emergencyFundTarget ?? 0) > 0;
  const isFunded = hasTarget && personal?.emergencyFundMissing === 0;

  const jobsBand = (ideal: number, max: number) => (
    <JobsBand
      ideal={ideal}
      max={max}
      idealLabel={t('band.ideal')}
      maximumLabel={t('band.maximum')}
      fmt={fmt}
    />
  );

  return (
    <div className={styles.calculator}>
      {/* A2: shared SegmentedControl, never bespoke pills */}
      <SegmentedControl
        ariaLabel={t('mode.ariaLabel')}
        value={mode}
        onChange={(m) => setMode(m)}
        options={[
          { value: 'personal', label: t('mode.personal') },
          { value: 'business', label: t('mode.business') },
        ]}
      />

      {mode === 'personal' ? (
        <>
          <PersonalInputs month={month} />

          <div className={results}>
            {personal?.dignityState ? (
              // F3 — the dignity state: no split, no gate, one caring next step.
              <div className={styles.stateCard} data-testid="dignity-state">
                <p className={styles.stateHeadline}>{t('dignity.headline')}</p>
                <p className={styles.stateBody}>{t('dignity.body')}</p>
                <LocaleLink
                  href="/tools/emergency-fund"
                  className={styles.stateLink}
                  prefetch={false}
                >
                  {t('dignity.cta')}
                </LocaleLink>
              </div>
            ) : personal ? (
              <>
                <div className={styles.headlineBlock}>
                  <p className={styles.headlineKicker}>{t('headline.kicker')}</p>
                  <p className={styles.headline}>
                    <span className={styles.headlineValue}>{fmt(personal.joblessMoney)}</span>{' '}
                    {t('headline.personalSuffix')}
                  </p>
                  {personal.joblessCostOfInflation !== null ? (
                    <p className={styles.costLine}>
                      {t('costLine.personal', {
                        cost: fmt(personal.joblessCostOfInflation),
                        years: MONEY_JOBS_COST_LINE_YEARS,
                      })}
                    </p>
                  ) : null}
                  {/* C3: the tool disclaimer on the free surface itself */}
                  <p className={styles.freeDisclaimer}>{t('disclaimer')}</p>
                </div>

                <PersonalSplit
                  split={personal}
                  fmt={fmt}
                  meaning={{
                    essentials: t('jobs.essentials.meaning'),
                    working: t('jobs.working.meaning'),
                    emergencyFund: !hasTarget
                      ? null
                      : isFunded
                        ? t('plan.cushionFunded')
                        : t('jobs.emergencyFund.meaning', {
                            target: fmt(personal.emergencyFundTarget),
                            current: fmt(personal.emergencyFundCurrent),
                          }),
                  }}
                  idealLabel={t('band.ideal')}
                  maximumLabel={t('band.maximum')}
                />

                {/* A3: share stays secondary — quiet link, never a second primary */}
                {personal.joblessMoney > 0 ? (
                  <div className={styles.shareRow}>
                    <button type="button" onClick={share} className={styles.stateLink}>
                      {copied ? t('share.copied') : t('share.cta')}
                    </button>
                  </div>
                ) : null}

                {gate(
                  hasTarget && !isFunded
                    ? ['timeline', 'projections', 'nextSteps']
                    : ['projections', 'nextSteps']
                )}

                {unlocked ? (
                  <section className={styles.planSection} data-testid="personal-plan">
                    <h2 className={styles.planTitle}>{t('plan.title')}</h2>
                    {personalPlan && hasTarget ? (
                      <p className={styles.planLine}>
                        {personalPlan.emergencyFundMonthsToTarget === 0
                          ? t('plan.cushionFunded')
                          : personalPlan.emergencyFundMonthsToTarget !== null
                            ? t('plan.cushionTimeline', {
                                months: Math.ceil(personalPlan.emergencyFundMonthsToTarget),
                              })
                            : t('plan.cushionUnreachable')}
                      </p>
                    ) : null}
                    {projections ? (
                      <>
                        <p className={styles.planLine}>{t('plan.projectionsIntro')}</p>
                        <div className={styles.projTableWrap}>
                          <table className={styles.projTable}>
                            <thead>
                              <tr>
                                <th scope="col">{t('plan.scenarioColumn')}</th>
                                <th scope="col">{t('plan.fiveYears')}</th>
                                <th scope="col">{t('plan.tenYears')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {projections.map((row, i) => (
                                <tr
                                  key={row.scenario}
                                  className={i === 0 ? styles.projRowLead : undefined}
                                >
                                  <th scope="row">
                                    {tShared(`scenarios.${row.scenario}`)}
                                    {hedgedLocale ? tShared('scenarios.usdSuffix') : ''}
                                  </th>
                                  <td className={styles.mono}>{fmt(row.fiveYear)}</td>
                                  <td className={styles.mono}>{fmt(row.tenYear)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className={styles.freeDisclaimer}>{tShared('disclaimer')}</p>
                      </>
                    ) : null}
                    {/* C1: BR-only dollar line — gated, hedge sentence directly beside it */}
                    {localeKey === 'pt-BR' ? (
                      <p className={styles.planLine}>
                        {t('plan.brDollarLine')} {t('plan.brDollarBothWays')}
                      </p>
                    ) : null}
                    <div className={styles.nextSteps}>
                      <LocaleLink
                        href="/tools/emergency-fund"
                        className={styles.nextStepLink}
                        prefetch={false}
                      >
                        {t('plan.nextCushion')}
                      </LocaleLink>
                      <LocaleLink
                        href="/tools/compound-interest"
                        className={styles.nextStepLink}
                        prefetch={false}
                      >
                        {t('plan.nextWorking')}
                      </LocaleLink>
                      {localeKey === 'pt-BR' ? (
                        <LocaleLink
                          href="/tools/currency-depreciation"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextCurrency')}
                        </LocaleLink>
                      ) : null}
                    </div>
                  </section>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div className={styles.inputsRow}>
            <AmountField
              label={t('inputs.revenueLabel')}
              help={t('inputs.revenueHelp')}
              amount={revenueField}
            />
            <AmountField
              label={t('inputs.burnLabel')}
              help={t('inputs.burnHelp')}
              amount={burnField}
            />
            <AmountField label={t('inputs.cashLabel')} amount={cashField} />
          </div>

          {business ? (
            <div className={results}>
              {business.runwayMode ? (
                // Decision 9: runway-led free surface; invest framing suppressed.
                <div className={styles.stateCard} data-testid="runway-mode">
                  <p className={styles.stateHeadline}>{t('runway.headline')}</p>
                  <p className={styles.stateBody}>
                    {t('runway.body', {
                      months: months(business.runwayMonths as number),
                      floor: fmt(business.operatingFloor),
                    })}
                  </p>
                </div>
              ) : (
                <div className={styles.headlineBlock}>
                  <p className={styles.headlineKicker}>{t('headline.kicker')}</p>
                  <p className={styles.headline}>
                    <span className={styles.headlineValue}>{fmt(business.idleExcess)}</span>{' '}
                    {t('headline.businessSuffix')}
                  </p>
                  {business.idleExcessCostOfInflation !== null ? (
                    <p className={styles.costLine}>
                      {t('costLine.business', {
                        cost: fmt(business.idleExcessCostOfInflation),
                        years: MONEY_JOBS_COST_LINE_YEARS,
                      })}
                    </p>
                  ) : null}
                  <p className={styles.freeDisclaimer}>{t('disclaimer')}</p>
                </div>
              )}

              <div className={styles.runwayStrip}>
                <JobCard
                  label={t('jobs.operatingFloor.label')}
                  value={fmt(business.operatingFloor)}
                  meaning={t('jobs.operatingFloor.meaning')}
                />
                {business.cashPositive ? (
                  <JobCard
                    label={t('jobs.coverage.label')}
                    value={t('jobs.coverage.value', {
                      months: months(business.grossCoverageMonths),
                    })}
                    meaning={t('jobs.coverage.meaning')}
                  />
                ) : (
                  <JobCard
                    label={t('jobs.runway.label')}
                    value={t('jobs.runway.value', {
                      months: months(business.runwayMonths as number),
                    })}
                    meaning={t('jobs.runway.meaning')}
                  />
                )}
                <JobCard
                  label={t('jobs.excess.label')}
                  value={fmt(business.excess)}
                  meaning={t('jobs.excess.meaning')}
                />
              </div>

              {!business.runwayMode && business.excess > 0
                ? jobsBand(business.excessIdeal, business.excessMax)
                : null}

              {!business.runwayMode && business.idleExcess > 0 ? (
                <div className={styles.shareRow}>
                  <button type="button" onClick={share} className={styles.stateLink}>
                    {copied ? t('share.copied') : t('share.cta')}
                  </button>
                </div>
              ) : null}

              {gate(
                business.runwayMode
                  ? ['runway', 'nextSteps']
                  : idleComparison
                    ? ['idleComparison', 'nextSteps']
                    : ['nextSteps']
              )}

              {unlocked ? (
                <section className={styles.planSection} data-testid="business-plan">
                  <h2 className={styles.planTitle}>{t('plan.title')}</h2>
                  {business.runwayMode ? (
                    <>
                      {/* Runway-led plan (decision 9): idle-cash table HELD. */}
                      <p className={styles.planLine}>
                        {t('plan.runwayLed', {
                          months: months(business.runwayMonths as number),
                          floor: fmt(business.operatingFloor),
                        })}
                      </p>
                      <div className={styles.nextSteps}>
                        <LocaleLink
                          href="/tools/card-fees"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextCardFees')}
                        </LocaleLink>
                        <LocaleLink
                          href="/business#founder"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextFounder')}
                        </LocaleLink>
                      </div>
                    </>
                  ) : (
                    <>
                      {idleComparison ? (
                        <p className={styles.planLine}>
                          {t('plan.idleComparison', {
                            amount: fmt(business.excessIdeal),
                            delta: fmt(idleComparison.difference),
                          })}
                          {idleComparison.hedged ? ` ${tShared('scenarios.hedgeNote')}` : ''}
                        </p>
                      ) : null}
                      <p className={styles.freeDisclaimer}>{tShared('disclaimer')}</p>
                      <div className={styles.nextSteps}>
                        <LocaleLink
                          href="/tools/idle-cash"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextIdleCash')}
                        </LocaleLink>
                        <LocaleLink
                          href="/tools/card-fees"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextCardFees')}
                        </LocaleLink>
                        <LocaleLink
                          href="/business#founder"
                          className={styles.nextStepLink}
                          prefetch={false}
                        >
                          {t('plan.nextFounder')}
                        </LocaleLink>
                      </div>
                    </>
                  )}
                </section>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
