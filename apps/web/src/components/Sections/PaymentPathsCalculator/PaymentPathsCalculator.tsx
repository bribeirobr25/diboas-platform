'use client';

/**
 * Payment Paths, calculator 12 (plan L29 §4, docs #481 §3): pay now or in instalments, for a purchase or a debt. A thin
 * renderer: every rule lives in `lib/payment-paths` (the form in `form.ts`, the comparison in the shared engine that
 * Practice also uses). Nothing typed here leaves the page: no URL, storage or analytics value.
 */
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { Select } from '@diboas/ui';
import { useLocale } from '@/components/Providers';
import { SegmentedControl } from '@/components/UI/SegmentedControl';
import { ToolNumberField, ToolResults } from '@/components/Sections/ToolNumberField';
import { useCalculatorAnalytics } from '@/hooks/useCalculatorAnalytics';
import type { SupportedLocale } from '@diboas/i18n/config';
import type { TypedNumber } from '@/lib/tools/useTypedNumber';
import {
  CURRENCIES,
  evaluateForm,
  exampleForm,
  parseCount,
  parseMoney,
  type CountField,
  type CurrencyCode,
  type Mode,
  type MoneyField,
  type PaymentPathsForm,
} from '@/lib/payment-paths';
import { differenceSentence, PaymentPathsResults } from './PaymentPathsResults';
import styles from './PaymentPathsCalculator.module.css';

const ANNOUNCE_DELAY_MS = 700;
/** The fields inside "Want to make the example more detailed?": a problem there opens it (audit of B2). */
const DETAIL_FIELDS: ReadonlySet<string> = new Set([
  'extraNow',
  'extraLater',
  'balloon',
  'horizon',
  'extraNowMonth',
  'extraLaterMonth',
]);

/** `enableAnalytics` is off inside a talk's panel, as for every calculator there. */
export function PaymentPathsCalculator({ enableAnalytics = true }: { enableAnalytics?: boolean }) {
  const intl = useTranslation();
  const { locale: rawLocale } = useLocale();
  const locale = (rawLocale ?? 'en') as SupportedLocale;
  const id = useId();
  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-payment-paths.${key}` }, values);

  const [form, setForm] = useState<PaymentPathsForm>(() => exampleForm('purchase', locale));
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
  const [showDetails, setShowDetails] = useState(false);
  const [currencyChanged, setCurrencyChanged] = useState(false);

  const outcome = useMemo(() => evaluateForm(form, locale), [form, locale]);
  const isWaiting = outcome.kind === 'invalid';

  // Generic open and compute events only: the signature stays on this page (never sent), so no amount leaves it.
  useCalculatorAnalytics(
    'payment-paths',
    locale,
    outcome.kind === 'result' ? JSON.stringify(form) : null,
    enableAnalytics
  );

  const update = (patch: Partial<PaymentPathsForm>) => setForm((prev) => ({ ...prev, ...patch }));
  const restart = (next: PaymentPathsForm) => {
    setForm(next);
    setLeft(new Set());
  };

  // The field the comparison waits for is named at the field itself, not only in a sentence (WCAG 3.3.1).
  const missing =
    outcome.kind === 'missing' && outcome.need !== 'zeroConfirm' ? outcome.need : null;
  const missingError = (field: string) => (missing === field ? t('errors.missing') : undefined);
  const problemInDetails =
    (outcome.kind === 'invalid' && outcome.fields.some((f) => DETAIL_FIELDS.has(f))) ||
    (missing === 'horizon' && !form.monthsUnknown);
  const detailsOpen = showDetails || problemInDetails;
  const detailsInUse =
    (!detailsOpen &&
      (['extraNow', 'extraLater', 'balloon'] as const).some((f) => form.money[f].trim() !== '')) ||
    (!detailsOpen && !form.monthsUnknown && form.counts.horizon.trim() !== '');

  const moneyNumber = (field: MoneyField): TypedNumber => {
    const parsed = parseMoney(form.money[field], locale, form.currency);
    return {
      isWaiting: !parsed.ok,
      isInvalid: (!parsed.ok && left.has(field)) || missing === field,
      set: () => {},
      field: {
        value: form.money[field],
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
          const value = event.target.value;
          // A confirmation is for the value it was given on: a new payment asks again (Dot, 8236730478).
          setForm((prev) => ({
            ...prev,
            money: { ...prev.money, [field]: value },
            ...(field === 'payment' ? { zeroConfirmed: false } : {}),
          }));
        },
        onBlur: () => setLeft((prev) => new Set(prev).add(field)),
      },
    };
  };
  const countNumber = (field: CountField): TypedNumber => {
    const parsed = parseCount(form.counts[field]);
    return {
      isWaiting: !parsed.ok,
      isInvalid: (!parsed.ok && left.has(field)) || missing === field,
      set: () => {},
      field: {
        value: form.counts[field],
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
          const value = event.target.value;
          // The repeat was confirmed for a number of months: a new period asks again (Dot, 8236730478).
          setForm((prev) => ({
            ...prev,
            counts: { ...prev.counts, [field]: value },
            ...(field === 'horizon' ? { repeatsConfirmed: false } : {}),
          }));
        },
        onBlur: () => setLeft((prev) => new Set(prev).add(field)),
      },
    };
  };

  // The one live region: once the reader pauses after a change, the difference sentence, or why there is none. Not on
  // load, and not for an unreadable amount, which its own field already says (audit of B2).
  const summary =
    outcome.kind === 'result'
      ? differenceSentence(outcome, locale, t)
      : outcome.kind === 'missing'
        ? t('errors.missing')
        : outcome.kind === 'refused'
          ? t(`errors.${outcome.reason}`)
          : '';
  const [announced, setAnnounced] = useState('');
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      return undefined;
    }
    const timer = setTimeout(() => setAnnounced(summary), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [summary, form]);

  const currencyNames = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'currency' });
    return Object.fromEntries(CURRENCIES.map((c) => [c, names.of(c) ?? c])) as Record<
      CurrencyCode,
      string
    >;
  }, [locale]);

  const debt = form.mode === 'debt';
  const paymentIsZero = (() => {
    const p = parseMoney(form.money.payment, locale, form.currency);
    return p.ok && p.state === 'known' && p.value === 0;
  })();
  const settleBlank = form.money.settle.trim() === '';
  const field = (name: MoneyField | CountField) => `${id}-${name}`;

  return (
    // `ph-no-capture`: PostHog never autocaptures inside (a rage-click on a result would carry its amounts).
    <div className={`${styles.calculator} ph-no-capture`}>
      <p className={styles.example}>{t('input.example')}</p>

      <div className={styles.modeRow}>
        <p id={`${id}-mode`} className={styles.label}>
          {t('mode.question')}
        </p>
        <SegmentedControl<Mode>
          ariaLabelledby={`${id}-mode`}
          value={form.mode}
          onChange={(mode) => restart({ ...exampleForm(mode, locale, form.currency) })}
          options={[
            { value: 'purchase', label: t('mode.purchase') },
            { value: 'debt', label: t('mode.debt') },
          ]}
        />
      </div>

      <div className={styles.inputsRow}>
        <div className={styles.field}>
          <label htmlFor={`${id}-currency`} className={styles.label}>
            {t('input.currency')}
          </label>
          <Select
            id={`${id}-currency`}
            value={form.currency}
            onChange={(e) => {
              restart(exampleForm(form.mode, locale, e.target.value as CurrencyCode));
              setCurrencyChanged(true);
            }}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c} · {currencyNames[c]}
              </option>
            ))}
          </Select>
          {currencyChanged ? <span className={styles.help}>{t('currency.change')}</span> : null}
        </div>
        <ToolNumberField
          id={field('available')}
          label={t('input.A')}
          number={moneyNumber('available')}
          classes={styles}
        />
        {debt ? (
          <>
            <ToolNumberField
              id={field('owed')}
              label={t('input.L')}
              number={moneyNumber('owed')}
              classes={styles}
            />
            <ToolNumberField
              id={field('settle')}
              label={t('input.Q')}
              number={moneyNumber('settle')}
              help={t('input.quoteNote')}
              classes={styles}
            >
              {settleBlank ? (
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={form.owedAsSettlement}
                    onChange={(e) => update({ owedAsSettlement: e.target.checked })}
                  />
                  <span>{t('input.assumeL')}</span>
                </label>
              ) : null}
            </ToolNumberField>
          </>
        ) : (
          <ToolNumberField
            id={field('price')}
            label={t('input.P')}
            number={moneyNumber('price')}
            classes={styles}
          />
        )}
        <ToolNumberField
          id={field('upfront')}
          label={debt ? t('input.partial') : t('input.D')}
          number={moneyNumber('upfront')}
          classes={styles}
        />
        <ToolNumberField
          id={field('payment')}
          label={t('input.p')}
          number={moneyNumber('payment')}
          classes={styles}
        >
          {paymentIsZero ? (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={form.zeroConfirmed}
                onChange={(e) => update({ zeroConfirmed: e.target.checked })}
              />
              <span>{t('input.zeroConfirm')}</span>
            </label>
          ) : null}
        </ToolNumberField>
        {form.monthsUnknown ? (
          <ToolNumberField
            id={field('horizon')}
            label={t('input.H')}
            number={countNumber('horizon')}
            inputMode="numeric"
            error={missingError('horizon') ?? t('errors.count')}
            classes={styles}
          />
        ) : (
          <ToolNumberField
            id={field('months')}
            label={t('input.N')}
            number={countNumber('months')}
            inputMode="numeric"
            error={missingError('months') ?? t('errors.count')}
            classes={styles}
          />
        )}
        <div className={styles.field}>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={form.monthsUnknown}
              onChange={(e) => update({ monthsUnknown: e.target.checked, repeatsConfirmed: false })}
            />
            <span>{t('input.partialPeriod')}</span>
          </label>
          {form.monthsUnknown ? (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={form.repeatsConfirmed}
                onChange={(e) => update({ repeatsConfirmed: e.target.checked })}
              />
              <span>
                {t(debt ? 'input.repeatAssumption' : 'input.repeatAssumptionPurchase', {
                  month:
                    parseCount(form.counts.horizon).ok && form.counts.horizon.trim()
                      ? form.counts.horizon.trim()
                      : '…',
                })}
              </span>
            </label>
          ) : null}
        </div>
      </div>

      {debt ? (
        <fieldset className={styles.group}>
          <legend className={styles.label}>{t('debt.question')}</legend>
          {(['settles', 'principalOnly', 'unknown'] as const).map((choice) => (
            <label key={choice} className={styles.check}>
              <input
                type="radio"
                name={`${id}-debt-end`}
                checked={form.debtEnd === choice}
                onChange={() => update({ debtEnd: choice })}
              />
              <span>
                {t(
                  choice === 'settles'
                    ? 'debt.full'
                    : choice === 'principalOnly'
                      ? 'debt.principalOnly'
                      : 'debt.unknown'
                )}
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <fieldset className={styles.group} aria-describedby={`${id}-funding-help`}>
        <legend className={styles.label}>{t('funding.question')}</legend>
        <div className={styles.choices}>
          {(['startingMoney', 'income', 'mixed', 'unknown'] as const).map((choice) => (
            <label key={choice} className={styles.check}>
              <input
                type="radio"
                name={`${id}-funding`}
                checked={form.funding === choice}
                onChange={() => update({ funding: choice })}
              />
              <span>
                {t(
                  choice === 'startingMoney'
                    ? 'funding.money'
                    : choice === 'income'
                      ? 'funding.income'
                      : choice === 'mixed'
                        ? 'funding.mixed'
                        : 'funding.unknown'
                )}
              </span>
            </label>
          ))}
        </div>
        {form.funding === 'mixed' ? (
          <ToolNumberField
            id={field('incomeShare')}
            label={t('funding.I')}
            number={moneyNumber('incomeShare')}
            error={missingError('incomeShare')}
            classes={styles}
          />
        ) : null}
        <p id={`${id}-funding-help`} className={styles.help}>
          {t('funding.help')}
        </p>
      </fieldset>

      <div>
        <button
          type="button"
          className={styles.disclosure}
          aria-expanded={detailsOpen}
          aria-controls={`${id}-details`}
          onClick={() => setShowDetails(!detailsOpen)}
        >
          {t('details.toggle')}
        </button>
        {detailsInUse ? <p className={styles.help}>{t('details.inUse')}</p> : null}
        <div id={`${id}-details`} hidden={!detailsOpen} className={styles.details}>
          <p className={styles.help}>{t('details.noDuplicate')}</p>
          <div className={styles.inputsRow}>
            <ExtraCost
              label={t('details.costNow')}
              timingName={`${id}-extra-now-timing`}
              timings={['today', 'month', 'unknown']}
              timing={form.extraNowTiming}
              onTiming={(timing) => update({ extraNowTiming: timing as 'today' })}
              amount={
                <ToolNumberField
                  id={field('extraNow')}
                  label={t('details.costNow')}
                  number={moneyNumber('extraNow')}
                  classes={styles}
                />
              }
              month={
                <ToolNumberField
                  id={field('extraNowMonth')}
                  label={t('details.monthLabel')}
                  number={countNumber('extraNowMonth')}
                  inputMode="numeric"
                  error={t('errors.count')}
                  classes={styles}
                />
              }
              t={t}
            />
            <ExtraCost
              label={t('details.costLater')}
              timingName={`${id}-extra-later-timing`}
              timings={['today', 'last', 'month', 'unknown']}
              timing={form.extraLaterTiming}
              onTiming={(timing) => update({ extraLaterTiming: timing })}
              amount={
                <ToolNumberField
                  id={field('extraLater')}
                  label={t('details.costLater')}
                  number={moneyNumber('extraLater')}
                  classes={styles}
                />
              }
              month={
                <ToolNumberField
                  id={field('extraLaterMonth')}
                  label={t('details.monthLabel')}
                  number={countNumber('extraLaterMonth')}
                  inputMode="numeric"
                  error={t('errors.count')}
                  classes={styles}
                />
              }
              t={t}
            />
          </div>
          <fieldset className={styles.group}>
            <legend className={styles.label}>{t('funding.extra')}</legend>
            <div className={styles.choices}>
              {(['startingMoney', 'income'] as const).map((choice) => (
                <label key={choice} className={styles.check}>
                  <input
                    type="radio"
                    name={`${id}-extra-funding`}
                    checked={form.extraFunding === choice}
                    onChange={() => update({ extraFunding: choice })}
                  />
                  <span>{t(choice === 'income' ? 'funding.income' : 'funding.money')}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className={styles.inputsRow}>
            {debt ? null : (
              <ToolNumberField
                id={field('balloon')}
                label={t('details.balloon')}
                number={moneyNumber('balloon')}
                classes={styles}
              />
            )}
            {form.monthsUnknown ? null : (
              <ToolNumberField
                id={field('horizon')}
                label={t('input.H')}
                number={countNumber('horizon')}
                inputMode="numeric"
                help={t('input.Hhelp')}
                error={t('errors.count')}
                classes={styles}
              />
            )}
          </div>
        </div>
      </div>

      <ToolResults isWaiting={isWaiting}>
        {outcome.kind === 'result' ? (
          <PaymentPathsResults outcome={outcome} locale={locale} t={t} />
        ) : outcome.kind === 'invalid' ? null : (
          <p className={styles.notice}>
            {outcome.kind === 'missing' ? t('errors.missing') : t(`errors.${outcome.reason}`)}
          </p>
        )}
      </ToolResults>
      <p className={styles.visuallyHidden} aria-live="polite">
        {announced}
      </p>

      <button
        type="button"
        className={styles.reset}
        onClick={() => {
          restart(exampleForm(form.mode, locale, form.currency));
          setCurrencyChanged(false);
        }}
      >
        {t('action.reset')}
      </button>
    </div>
  );
}

function ExtraCost({
  label,
  timingName,
  timings,
  timing,
  onTiming,
  amount,
  month,
  t,
}: {
  label: string;
  timingName: string;
  timings: readonly ('today' | 'last' | 'month' | 'unknown')[];
  timing: 'today' | 'last' | 'month' | 'unknown';
  onTiming: (timing: 'today' | 'last' | 'month' | 'unknown') => void;
  amount: React.ReactNode;
  month: React.ReactNode;
  t: (key: string) => string;
}) {
  return (
    <div className={styles.extra}>
      {amount}
      <fieldset className={styles.group}>
        <legend className={styles.label}>
          {t('details.timing')} <span className={styles.visuallyHidden}>({label})</span>
        </legend>
        <div className={styles.choices}>
          {timings.map((choice) => (
            <label key={choice} className={styles.check}>
              <input
                type="radio"
                name={timingName}
                checked={timing === choice}
                onChange={() => onTiming(choice)}
              />
              <span>{t(`details.${choice === 'month' ? 'month' : choice}`)}</span>
            </label>
          ))}
        </div>
        {timing === 'month' ? month : null}
      </fieldset>
    </div>
  );
}

export default PaymentPathsCalculator;
