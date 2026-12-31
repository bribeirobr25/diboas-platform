/**
 * The Payment Paths page's form, turned into the engine's input (plan L29 §4, docs #481 §3). Pure: no React, browser
 * or translation, so every rule of the page is tested here. Amounts arrive as text and are read with `parseMoney`:
 * blank is unknown, never 0; an invalid text stops the comparison instead of being guessed at.
 */
import type { SupportedLocale } from '@diboas/i18n/config';
import { comparePaths } from './engine';
import { known, PaymentPathsError, UNKNOWN, type Amount, type CurrencyCode } from './money';
import { parseMoney, type ParsedMoney } from './parse';
import {
  CONTRACT,
  type ExtraCost,
  type Funding,
  type PathInput,
  type PaymentPathsInput,
  type PaymentPathsResult,
} from './types';

export type Mode = 'purchase' | 'debt';
export type FundingChoice = 'startingMoney' | 'income' | 'mixed' | 'unknown';
export type DebtEndChoice = 'unknown' | 'settles' | 'principalOnly';
/** When an extra cost is paid. The pay-now path has no final month. */
export type ExtraTiming = 'today' | 'last' | 'month' | 'unknown';

/** Every amount field, as typed. */
export const MONEY_FIELDS = [
  'available',
  'price',
  'owed',
  'settle',
  'upfront',
  'payment',
  'incomeShare',
  'extraNow',
  'extraLater',
  'balloon',
] as const;
export type MoneyField = (typeof MONEY_FIELDS)[number];

/** Every whole-number field (months), as typed. */
export const COUNT_FIELDS = ['months', 'horizon', 'extraNowMonth', 'extraLaterMonth'] as const;
export type CountField = (typeof COUNT_FIELDS)[number];

export interface PaymentPathsForm {
  readonly mode: Mode;
  readonly currency: CurrencyCode;
  readonly money: Readonly<Record<MoneyField, string>>;
  readonly counts: Readonly<Record<CountField, string>>;
  /** "I don't know how long payments would last yet": the count is unknown. */
  readonly monthsUnknown: boolean;
  /** With an unknown count: the payment is assumed to repeat through the comparison period. */
  readonly repeatsConfirmed: boolean;
  /** A monthly payment of 0 is used only when confirmed. */
  readonly zeroConfirmed: boolean;
  /** Debt mode, no settlement amount entered: use the amount still owed as the example settlement. */
  readonly owedAsSettlement: boolean;
  readonly funding: FundingChoice;
  readonly debtEnd: DebtEndChoice;
  readonly extraNowTiming: Exclude<ExtraTiming, 'last'>;
  readonly extraLaterTiming: ExtraTiming;
  /** Who pays a dated extra cost after today. */
  readonly extraFunding: 'startingMoney' | 'income';
}

/** The example currency follows the page's language until the reader picks another (docs #481 §4). */
export const DEFAULT_CURRENCY: Record<SupportedLocale, CurrencyCode> = {
  en: 'USD',
  'pt-BR': 'BRL',
  es: 'EUR',
  de: 'EUR',
};

/**
 * The example, in major units: docs #480 Draft 02's fixtures, which #481 §5 shares with the workbook. Purchase: 9,000
 * available, 6,000 now or 2,000 down and 10 × 450. Debt: 4,000 owed, 3,600 to settle today or 10 × 420. Funded from
 * the starting money (plan L29 §9.6: "all from income" would favour instalments).
 */
export const EXAMPLE = {
  purchase: { available: 9000, price: 6000, upfront: 2000, payment: 450, months: 10 },
  debt: { available: 9000, owed: 4000, settle: 3600, upfront: 0, payment: 420, months: 10 },
} as const;

/** Writes a whole amount the way the page's language reads it back (`parseMoney` accepts it). */
export function exampleText(major: number, locale: SupportedLocale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: true }).format(
    major
  );
}

const EMPTY_MONEY: Record<MoneyField, string> = {
  available: '',
  price: '',
  owed: '',
  settle: '',
  upfront: '',
  payment: '',
  incomeShare: '',
  extraNow: '',
  extraLater: '',
  balloon: '',
};

/** The example for a mode, keeping the currency the reader chose. */
export function exampleForm(
  mode: Mode,
  locale: SupportedLocale,
  currency: CurrencyCode = DEFAULT_CURRENCY[locale]
): PaymentPathsForm {
  const e = EXAMPLE[mode];
  const text = (major: number) => exampleText(major, locale);
  return {
    mode,
    currency,
    money: {
      ...EMPTY_MONEY,
      available: text(e.available),
      upfront: text(e.upfront),
      payment: text(e.payment),
      ...(mode === 'purchase'
        ? { price: text(EXAMPLE.purchase.price) }
        : { owed: text(EXAMPLE.debt.owed), settle: text(EXAMPLE.debt.settle) }),
    },
    counts: { months: String(e.months), horizon: '', extraNowMonth: '', extraLaterMonth: '' },
    monthsUnknown: false,
    repeatsConfirmed: false,
    zeroConfirmed: false,
    owedAsSettlement: false,
    funding: 'startingMoney',
    // The debt example states that both paths settle it: the quote today, the ten payments over time (docs #480).
    debtEnd: mode === 'debt' ? 'settles' : 'unknown',
    extraNowTiming: 'today',
    extraLaterTiming: 'today',
    extraFunding: 'startingMoney',
  };
}

/** A whole number of months, 1 to 600, or why not. Blank is "not given". */
export type ParsedCount =
  | { readonly ok: true; readonly state: 'blank' }
  | { readonly ok: true; readonly state: 'known'; readonly value: number }
  | { readonly ok: false };

export function parseCount(text: string): ParsedCount {
  const value = text.trim();
  if (value === '') return { ok: true, state: 'blank' };
  if (!/^[1-9]\d{0,2}$/.test(value)) return { ok: false };
  const n = Number(value);
  return n <= 600 ? { ok: true, state: 'known', value: n } : { ok: false };
}

/** Which fields are shown, and so read, in the form's current state. */
export function shownMoneyFields(form: PaymentPathsForm): ReadonlySet<MoneyField> {
  const shown = new Set<MoneyField>(['available', 'upfront', 'payment', 'extraNow', 'extraLater']);
  if (form.mode === 'purchase') shown.add('price').add('balloon');
  else shown.add('owed').add('settle');
  if (form.funding === 'mixed') shown.add('incomeShare');
  return shown;
}

export function shownCountFields(form: PaymentPathsForm): ReadonlySet<CountField> {
  const shown = new Set<CountField>(['horizon']);
  if (!form.monthsUnknown) shown.add('months');
  if (form.extraNowTiming === 'month') shown.add('extraNowMonth');
  if (form.extraLaterTiming === 'month') shown.add('extraLaterMonth');
  return shown;
}

export type FormOutcome =
  /** A field cannot be read: its own message says why; nothing is compared. */
  | { readonly kind: 'invalid'; readonly fields: readonly (MoneyField | CountField)[] }
  /** Something required is missing or needs a confirmation (`errors.missing`). */
  | {
      readonly kind: 'missing';
      readonly need: 'months' | 'horizon' | 'zeroConfirm' | 'incomeShare';
    }
  /** The engine refused the amounts as a plan (`errors.inconsistent`) or as values (`errors.invalid`). */
  | { readonly kind: 'refused'; readonly reason: 'inconsistent' | 'invalid' }
  | {
      readonly kind: 'result';
      readonly input: PaymentPathsInput;
      readonly result: PaymentPathsResult;
      /** The months the two paths are measured over. */
      readonly horizon: number;
      /** The count of monthly payments, when known. */
      readonly months: number | null;
    };

const amountOf = (p: ParsedMoney & { ok: true }, provenance: 'quoted' | 'illustrative'): Amount =>
  p.state === 'known' ? known(p.value, provenance) : UNKNOWN;

/** Reads the form and runs the engine. Never throws for a reader's input: every refusal is a typed outcome. */
export function evaluateForm(form: PaymentPathsForm, locale: SupportedLocale): FormOutcome {
  try {
    return evaluate(form, locale);
  } catch (error) {
    if (!(error instanceof PaymentPathsError)) throw error;
    const inconsistent = error.code === 'contradiction' || error.code === 'overpayment';
    return { kind: 'refused', reason: inconsistent ? 'inconsistent' : 'invalid' };
  }
}

function evaluate(form: PaymentPathsForm, locale: SupportedLocale): FormOutcome {
  const moneyShown = shownMoneyFields(form);
  const countsShown = shownCountFields(form);
  const money = {} as Record<MoneyField, ParsedMoney & { ok: true }>;
  const counts = {} as Record<CountField, ParsedCount & { ok: true }>;
  const bad: (MoneyField | CountField)[] = [];
  for (const field of moneyShown) {
    const parsed = parseMoney(form.money[field], locale, form.currency);
    if (parsed.ok) money[field] = parsed;
    else bad.push(field);
  }
  for (const field of countsShown) {
    const parsed = parseCount(form.counts[field]);
    if (parsed.ok) counts[field] = parsed;
    else bad.push(field);
  }
  if (bad.length > 0) return { kind: 'invalid', fields: bad };

  const countOf = (field: CountField): number | null => {
    const c = counts[field];
    return c && c.state === 'known' ? c.value : null;
  };
  const months = form.monthsUnknown ? null : countOf('months');
  if (!form.monthsUnknown && months === null) return { kind: 'missing', need: 'months' };
  const horizon = countOf('horizon') ?? months;
  if (horizon === null) return { kind: 'missing', need: 'horizon' };

  const payment = money.payment;
  if (payment.state === 'known' && payment.value === 0 && !form.zeroConfirmed)
    return { kind: 'missing', need: 'zeroConfirm' };
  if (form.funding === 'mixed' && money.incomeShare.state !== 'known')
    return { kind: 'missing', need: 'incomeShare' };

  // A dated extra cost; "today" joins the path's upfront amount instead (docs #481 §5: C0 includes known upfront costs).
  const extraOf = (
    amount: ParsedMoney & { ok: true },
    timing: ExtraTiming,
    month: number | null
  ): ExtraCost | null => {
    if (amount.state !== 'known' || timing === 'today') return null;
    const a = known(amount.value);
    if (timing === 'unknown') return { amount: a, timing: { kind: 'unknown' } };
    const at = timing === 'last' ? months : month;
    // The final month of an unknown count, or an approximate month not given: the date is not known.
    if (at === null) return { amount: a, timing: { kind: 'unknown' } };
    return {
      amount: a,
      timing:
        timing === 'month' ? { kind: 'approximateMonth', month: at } : { kind: 'month', month: at },
      fundedBy: form.extraFunding,
    };
  };
  const todayExtra = (amount: ParsedMoney & { ok: true }, timing: ExtraTiming) =>
    amount.state === 'known' && timing === 'today' ? amount.value : 0;
  const withToday = (base: Amount, extra: number): Amount =>
    base.state === 'known' && extra > 0 ? known(base.value + extra, base.provenance) : base;

  const funding: Funding =
    form.funding === 'income'
      ? { kind: 'income' }
      : form.funding === 'unknown'
        ? { kind: 'unknown' }
        : form.funding === 'mixed' && money.incomeShare.state === 'known'
          ? { kind: 'incomePerMonth', value: money.incomeShare.value }
          : { kind: 'startingMoney' };
  // The pay-now path has no monthly payments, and its dated extra costs carry their own funding: how the instalments
  // would be paid says nothing about it (audit of B2: "not sure yet" made its money at the period end unknown).
  const nowFunding: Funding = { kind: 'startingMoney' };

  const extraNow = extraOf(money.extraNow, form.extraNowTiming, countOf('extraNowMonth'));
  const extraLater = extraOf(money.extraLater, form.extraLaterTiming, countOf('extraLaterMonth'));
  const laterExtras: ExtraCost[] = [];
  if (extraLater) laterExtras.push(extraLater);
  if (form.mode === 'purchase' && money.balloon.state === 'known' && money.balloon.value > 0)
    laterExtras.push(
      months === null
        ? { amount: known(money.balloon.value), timing: { kind: 'unknown' } }
        : {
            amount: known(money.balloon.value),
            timing: { kind: 'month', month: months },
            fundedBy: form.extraFunding,
          }
    );

  if (form.mode === 'debt' && form.debtEnd === 'principalOnly') {
    // No interest and no fees: an extra cost on the instalment path contradicts it. Folded into today's payment it
    // would be taken off the balance as if it repaid the debt (audit of B2), so it is refused here, as the engine
    // refuses a dated one.
    if (money.extraLater.state === 'known' && money.extraLater.value > 0)
      return { kind: 'refused', reason: 'inconsistent' };
  }
  if (form.mode === 'debt' && form.debtEnd === 'settles' && months !== null) {
    // "The schedule settles the debt" while the schedule pays less than what is owed: refused, never shown as a debt
    // left of 0 (audit of B2: the example's answer stayed selected after the payments changed).
    const [owed, part, pay] = [money.owed, money.upfront, payment];
    if (
      owed.state === 'known' &&
      part.state === 'known' &&
      pay.state === 'known' &&
      part.value + months * pay.value < owed.value
    )
      return { kind: 'refused', reason: 'inconsistent' };
  }

  let nowUpfront: Amount;
  let nowEnd: PathInput['debtEnd'];
  if (form.mode === 'purchase') {
    nowUpfront = amountOf(money.price, 'illustrative');
  } else if (money.settle.state === 'known') {
    nowUpfront = known(money.settle.value, 'quoted');
    nowEnd = { kind: 'settles' };
  } else if (form.owedAsSettlement && money.owed.state === 'known') {
    nowUpfront = known(money.owed.value, 'illustrative');
    nowEnd = { kind: 'settles' };
  } else {
    nowUpfront = UNKNOWN;
    nowEnd = { kind: 'unknown' };
  }

  const now: PathInput = {
    upfront: withToday(nowUpfront, todayExtra(money.extraNow, form.extraNowTiming)),
    payment: known(0),
    months: 0,
    funding: nowFunding,
    ...(extraNow ? { extras: [extraNow] } : {}),
    ...(form.mode === 'debt' ? { debtEnd: nowEnd } : {}),
  };
  const overTime: PathInput = {
    upfront: withToday(
      amountOf(money.upfront, 'illustrative'),
      todayExtra(money.extraLater, form.extraLaterTiming)
    ),
    payment: amountOf(payment, 'illustrative'),
    months: months ?? 'unknown',
    ...(months === null ? { repeatsConfirmed: form.repeatsConfirmed } : {}),
    funding,
    ...(laterExtras.length > 0 ? { extras: laterExtras } : {}),
    ...(form.mode === 'debt'
      ? {
          debtEnd:
            form.debtEnd === 'settles'
              ? { kind: 'settles' as const }
              : form.debtEnd === 'principalOnly'
                ? { kind: 'principalOnly' as const, balance: amountOf(money.owed, 'illustrative') }
                : { kind: 'unknown' as const },
        }
      : {}),
  };

  const input: PaymentPathsInput = {
    contract: CONTRACT,
    currency: form.currency,
    mode: form.mode,
    available: amountOf(money.available, 'illustrative'),
    horizon,
    now,
    overTime,
  };
  return { kind: 'result', input, result: comparePaths(input), horizon, months };
}
