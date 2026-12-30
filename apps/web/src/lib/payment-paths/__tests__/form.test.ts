/**
 * The Payment Paths page's form (plan L29 §4): what a reader types, read the way the page reads it, against docs #480
 * Draft 02's and #481 §5's cases. Amounts here are major units; the engine works in hundredths.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CURRENCY,
  evaluateForm,
  exampleForm,
  parseMoney,
  type Amount,
  type FormOutcome,
  type PaymentPathsForm,
} from '..';

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const val = (a: Amount | null) =>
  a === null ? null : a.state === 'known' ? a.value / 100 : a.state;
const result = (o: FormOutcome) => {
  if (o.kind !== 'result') throw new Error(`expected a result, got ${JSON.stringify(o)}`);
  return o;
};
const withMoney = (
  form: PaymentPathsForm,
  money: Partial<PaymentPathsForm['money']>,
  rest: Partial<PaymentPathsForm> = {}
): PaymentPathsForm => ({ ...form, ...rest, money: { ...form.money, ...money } });
const withCounts = (
  form: PaymentPathsForm,
  counts: Partial<PaymentPathsForm['counts']>
): PaymentPathsForm => ({ ...form, counts: { ...form.counts, ...counts } });

describe('the example (docs #480 Draft 02), in every language', () => {
  it.each(LOCALES)('should read its own example text back exactly in %s', (locale) => {
    const form = exampleForm('purchase', locale);
    expect(form.currency).toBe(DEFAULT_CURRENCY[locale]);
    for (const text of [form.money.available, form.money.price, form.money.payment])
      expect(parseMoney(text, locale, form.currency).ok, text).toBe(true);
  });

  it.each(LOCALES)(
    'should compare the purchase: 6,000 now or 2,000 + 10 × 450, in %s',
    (locale) => {
      const { result: r } = result(evaluateForm(exampleForm('purchase', locale), locale));
      expect([
        val(r.now.paidToday),
        val(r.now.fullTotal),
        val(r.now.leftToday),
        val(r.now.leftAtHorizon),
      ]).toEqual([6000, 6000, 3000, 3000]);
      expect([
        val(r.overTime.paidToday),
        val(r.overTime.fullTotal),
        val(r.overTime.leftToday),
        val(r.overTime.leftAtHorizon),
      ]).toEqual([2000, 6500, 7000, 2500]);
      expect(r.difference).toEqual({ basis: 'fullTerms', value: 50000 });
    }
  );

  it.each(LOCALES)(
    'should compare the debt: 3,600 today or 10 × 420, both settling, in %s',
    (locale) => {
      const { result: r } = result(evaluateForm(exampleForm('debt', locale), locale));
      expect([val(r.now.leftToday), val(r.now.leftAtHorizon), val(r.now.debtLeft)]).toEqual([
        5400, 5400, 0,
      ]);
      expect([
        val(r.overTime.leftToday),
        val(r.overTime.leftAtHorizon),
        val(r.overTime.debtLeft),
      ]).toEqual([9000, 4800, 0]);
    }
  );
});

describe('docs #481 §5 cases through the form', () => {
  const en = exampleForm('purchase', 'en');

  it('Extra: 1,000 down, 4 × 500, a final 250 and a 100 fee today, all from starting money', () => {
    const form = withCounts(
      withMoney(en, {
        available: '8,000',
        upfront: '1,000',
        payment: '500',
        balloon: '250',
        extraLater: '100',
      }),
      { months: '4' }
    );
    const { result: r } = result(evaluateForm({ ...form, extraLaterTiming: 'today' }, 'en'));
    expect([
      val(r.overTime.fullTotal),
      val(r.overTime.leftToday),
      val(r.overTime.leftAtHorizon),
    ]).toEqual([3350, 6900, 4650]);
  });

  it('Extra with an unknown date: the timing is unresolved, never 0 and never counted twice', () => {
    const form = withCounts(
      withMoney(en, { available: '8,000', upfront: '1,000', payment: '500', extraLater: '100' }),
      { months: '4' }
    );
    const { result: r } = result(evaluateForm({ ...form, extraLaterTiming: 'unknown' }, 'en'));
    expect(r.overTime.flags.timingUnresolved).toBe(true);
    expect(val(r.overTime.leftAtHorizon)).toBe('unknown');
    // The full terms are still known: the undated fee counts once in the total (#481 §5), 1,000 + 4 × 500 + 100.
    expect(val(r.overTime.fullTotal)).toBe(3100);
    expect(r.difference).toEqual({ basis: 'fullTerms', value: 310000 - 600000 });
  });

  it('Principal only: 1,000 owed, 10 × 100, measured at month 6 and funded, leaves 400', () => {
    const debt = exampleForm('debt', 'en');
    const form = withCounts(
      withMoney(
        debt,
        { available: '5,000', owed: '1,000', settle: '', upfront: '0', payment: '100' },
        {
          debtEnd: 'principalOnly',
        }
      ),
      { months: '10', horizon: '6' }
    );
    const { result: r } = result(evaluateForm(form, 'en'));
    expect(val(r.overTime.debtLeft)).toBe(400);
    // No settlement amount and not using the balance as one: paying now is unknown, never 0.
    expect(val(r.now.paidToday)).toBe('unknown');
  });

  it('Debt: the balance used as the example settlement only when the reader says so', () => {
    const debt = withMoney(exampleForm('debt', 'en'), { settle: '' });
    expect(val(result(evaluateForm(debt, 'en')).result.now.paidToday)).toBe('unknown');
    const assumed = { ...debt, owedAsSettlement: true };
    const { result: r } = result(evaluateForm(assumed, 'en'));
    expect(val(r.now.paidToday)).toBe(4000);
    expect(r.now.paidToday).toMatchObject({ provenance: 'illustrative' });
  });

  it('Same purchase, money only: a shortfall in month 11, never a negative amount left', () => {
    const form = withCounts(
      withMoney(en, { available: '6,000', price: '6,000', upfront: '0', payment: '550' }),
      {
        months: '12',
      }
    );
    const { result: r } = result(evaluateForm(form, 'en'));
    expect(r.overTime.firstShortfall).toEqual({ month: 11, gap: 5000 });
    expect(r.overTime.leftAtHorizon).toBeNull();
  });
});

describe('unknown is never zero, and nothing is guessed', () => {
  const en = exampleForm('purchase', 'en');

  it('should keep a blank starting amount unknown: costs stay, starting money is unknown', () => {
    const { result: r } = result(evaluateForm(withMoney(en, { available: '' }), 'en'));
    expect(val(r.overTime.fullTotal)).toBe(6500);
    expect([val(r.now.leftToday), val(r.overTime.leftAtHorizon)]).toEqual(['unknown', 'unknown']);
  });

  it('should keep a blank monthly payment unknown, never a schedule of zeros', () => {
    const { result: r } = result(evaluateForm(withMoney(en, { payment: '' }), 'en'));
    expect(val(r.overTime.costToHorizon)).toBe('unknown');
    expect(val(r.overTime.fullTotal)).toBe('unknown');
    expect(r.difference.basis).toBe('hidden');
  });

  it('should ask for the number of payments instead of inventing one', () => {
    expect(evaluateForm(withCounts(en, { months: '' }), 'en')).toEqual({
      kind: 'missing',
      need: 'months',
    });
  });

  it('should need a period and a confirmed repeat before measuring an unknown count', () => {
    const unknown = { ...en, monthsUnknown: true };
    expect(evaluateForm(unknown, 'en')).toEqual({ kind: 'missing', need: 'horizon' });
    const measured = withCounts(unknown, { horizon: '6' });
    const { result: unconfirmed } = result(evaluateForm(measured, 'en'));
    expect(unconfirmed.overTime.flags.scheduleUnknown).toBe(true);
    expect(val(unconfirmed.overTime.costToHorizon)).toBe('unknown');
    const { result: confirmed } = result(
      evaluateForm({ ...measured, repeatsConfirmed: true }, 'en')
    );
    expect(confirmed.overTime.flags.periodAssumption).toBe(true);
    expect(val(confirmed.overTime.costToHorizon)).toBe(2000 + 6 * 450);
    expect(val(confirmed.overTime.fullTotal)).toBe('unknown');
  });

  it('should use a monthly payment of zero only once confirmed', () => {
    const zero = withMoney(en, { payment: '0' });
    expect(evaluateForm(zero, 'en')).toEqual({ kind: 'missing', need: 'zeroConfirm' });
    expect(evaluateForm({ ...zero, zeroConfirmed: true }, 'en').kind).toBe('result');
  });

  it('should need the income share for "a bit of both", and refuse one above the payment', () => {
    const mixed = { ...en, funding: 'mixed' as const };
    expect(evaluateForm(mixed, 'en')).toEqual({ kind: 'missing', need: 'incomeShare' });
    const { result: r } = result(evaluateForm(withMoney(mixed, { incomeShare: '300' }), 'en'));
    expect(val(r.overTime.incomeUsed)).toBe(3000);
    expect(evaluateForm(withMoney(mixed, { incomeShare: '500' }), 'en')).toEqual({
      kind: 'refused',
      reason: 'inconsistent',
    });
  });

  it('should refuse an unreadable amount and name the field, and ignore a field that is not shown', () => {
    expect(evaluateForm(withMoney(en, { payment: '4,50' }), 'en')).toEqual({
      kind: 'invalid',
      fields: ['payment'],
    });
    // The debt fields are not on the purchase form: whatever they hold is not read.
    expect(evaluateForm(withMoney(en, { owed: 'abc' }), 'en').kind).toBe('result');
  });

  it('should refuse a fraction of a peso and a value above the ceiling, never round or clamp', () => {
    const clp = exampleForm('purchase', 'en', 'CLP');
    expect(evaluateForm(withMoney(clp, { payment: '450.5' }), 'en')).toEqual({
      kind: 'invalid',
      fields: ['payment'],
    });
    expect(evaluateForm(withMoney(en, { price: '100,000,000,001' }), 'en')).toEqual({
      kind: 'invalid',
      fields: ['price'],
    });
    expect(evaluateForm(withCounts(en, { months: '601' }), 'en')).toEqual({
      kind: 'invalid',
      fields: ['months'],
    });
  });

  it('should keep a debt path without a stated end open: debt left unknown, never 0', () => {
    const debt = { ...exampleForm('debt', 'en'), debtEnd: 'unknown' as const };
    expect(val(result(evaluateForm(debt, 'en')).result.overTime.debtLeft)).toBe('unknown');
  });
});

describe('the catalogue ships only what the page shows (no text before its feature: live check of #1207)', () => {
  const root = path.resolve(__dirname, '../../../../../..');
  const component = path.join(root, 'apps/web/src/components/Sections/PaymentPathsCalculator');
  const source = readdirSync(component)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => readFileSync(path.join(component, f), 'utf8'))
    .join('\n');
  // Keys that ToolPage reads for every calculator, and those the page builds from a choice.
  const PAGE = /^(seo|hero|landing|lessonLink)\.|^disclaimer$/;
  const BUILT = [
    /^errors\.(invalid|inconsistent)$/,
    /^difference\.(full|period)(More|Less|Same)$/,
    /^details\.(today|last|month|unknown)$/,
  ];
  const flat = (node: unknown, prefix = ''): string[] =>
    typeof node === 'string'
      ? [prefix]
      : Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
          flat(v, prefix ? `${prefix}.${k}` : k)
        );

  it.each(LOCALES)('should use every key of the %s catalogue on the page', (locale) => {
    const catalogue = JSON.parse(
      readFileSync(
        path.join(root, `packages/i18n/translations/${locale}/tools-payment-paths.json`),
        'utf8'
      )
    );
    const unused = flat(catalogue).filter(
      (key) => !PAGE.test(key) && !BUILT.some((re) => re.test(key)) && !source.includes(`'${key}'`)
    );
    expect(unused).toEqual([]);
    // Nothing of a later feature: the return illustration, the workbook (#480), the talk panel (B3).
    expect(JSON.stringify(catalogue)).not.toMatch(/"return"|"workbook"|"panel"/);
  });

  it('should find every key the page asks for in the catalogue', () => {
    const catalogue = flat(
      JSON.parse(
        readFileSync(
          path.join(root, 'packages/i18n/translations/en/tools-payment-paths.json'),
          'utf8'
        )
      )
    );
    const asked = [...source.matchAll(/\bt\(\s*'([a-zA-Z.]+)'/g)].map((m) => m[1]);
    expect(asked.length).toBeGreaterThan(30);
    expect(asked.filter((key) => !catalogue.includes(key))).toEqual([]);
  });
});

describe('the audit of B2: each finding, pinned', () => {
  const debt = exampleForm('debt', 'en');

  it('should refuse a fee on a debt with no interest or fees, never take it off the balance', () => {
    const noFees = withCounts(
      withMoney(
        debt,
        {
          available: '5,000',
          owed: '1,000',
          settle: '',
          upfront: '0',
          payment: '100',
          extraLater: '50',
        },
        {
          debtEnd: 'principalOnly',
        }
      ),
      { months: '9' }
    );
    for (const timing of ['today', 'last', 'unknown'] as const)
      expect(evaluateForm({ ...noFees, extraLaterTiming: timing }, 'en'), timing).toEqual({
        kind: 'refused',
        reason: 'inconsistent',
      });
    // Ten payments of 100 repay 1,000 exactly: not an overpayment.
    const exact = withCounts(withMoney(noFees, { extraLater: '' }), { months: '10' });
    expect(val(result(evaluateForm(exact, 'en')).result.overTime.debtLeft)).toBe(0);
  });

  it("should refuse Dot's case: 1,000 owed, 10 × 50, no interest or fees, a 100 fee today (8236730478)", () => {
    const form = withCounts(
      withMoney(
        debt,
        {
          available: '5,000',
          owed: '1,000',
          settle: '',
          upfront: '0',
          payment: '50',
          extraLater: '100',
        },
        {
          debtEnd: 'principalOnly',
          extraLaterTiming: 'today',
        }
      ),
      { months: '10' }
    );
    expect(evaluateForm(form, 'en')).toEqual({ kind: 'refused', reason: 'inconsistent' });
    // Without the fee: 1,000 − 10 × 50 = 500 left, never 400.
    expect(
      val(result(evaluateForm(withMoney(form, { extraLater: '' }), 'en')).result.overTime.debtLeft)
    ).toBe(500);
  });

  it('should refuse "the schedule settles the debt" when it pays less than what is owed', () => {
    expect(evaluateForm(withMoney(debt, { payment: '100' }), 'en')).toEqual({
      kind: 'refused',
      reason: 'inconsistent',
    });
    // A settlement today below the balance is a quote, not a contradiction.
    expect(evaluateForm(withMoney(debt, { settle: '3,000' }), 'en').kind).toBe('result');
  });

  it("should leave the pay-now column alone when the instalments' funding is not known", () => {
    const { result: r } = result(evaluateForm({ ...debt, funding: 'unknown' }, 'en'));
    expect([val(r.now.leftAtHorizon), val(r.now.debtLeft)]).toEqual([5400, 0]);
    expect(val(r.overTime.leftAtHorizon)).toBe('unknown');
  });

  it.each(LOCALES)(
    "should keep the pay-now purchase whole when the installments' funding is unknown, in %s (Dot, 8236730478)",
    (locale) => {
      const { result: r } = result(
        evaluateForm({ ...exampleForm('purchase', locale), funding: 'unknown' }, locale)
      );
      expect([val(r.now.leftToday), val(r.now.leftAtHorizon)]).toEqual([3000, 3000]);
      expect(val(r.overTime.leftAtHorizon)).toBe('unknown');
    }
  );

  it("should still respect a dated pay-now extra's own funding", () => {
    const en = withMoney(exampleForm('purchase', 'en'), { extraNow: '100' });
    const form = withCounts(
      { ...en, funding: 'unknown', extraNowTiming: 'month', extraFunding: 'income' },
      {
        extraNowMonth: '3',
      }
    );
    const { result: r } = result(evaluateForm(form, 'en'));
    expect([val(r.now.leftAtHorizon), val(r.now.incomeUsed)]).toEqual([3000, 100]);
  });

  it('should refuse a sum above the ceiling as a typed outcome, never an exception', () => {
    const en = exampleForm('purchase', 'en');
    const over = withMoney(en, { price: '100,000,000,000', extraNow: '1' });
    expect(evaluateForm({ ...over, extraNowTiming: 'today' }, 'en')).toEqual({
      kind: 'refused',
      reason: 'invalid',
    });
  });

  it('should leave undated a final payment or a final-month cost of an unknown count, and an approximate month not given', () => {
    const en = exampleForm('purchase', 'en');
    const unknownCount = withCounts(
      withMoney(
        { ...en, monthsUnknown: true, repeatsConfirmed: true },
        { balloon: '250', extraLater: '100' },
        {
          extraLaterTiming: 'last',
        }
      ),
      { horizon: '6' }
    );
    const { input } = result(evaluateForm(unknownCount, 'en'));
    expect(input.overTime.extras?.map((e) => e.timing.kind)).toEqual(['unknown', 'unknown']);
    const approximate = withMoney({ ...en, extraLaterTiming: 'month' }, { extraLater: '100' });
    expect(result(evaluateForm(approximate, 'en')).input.overTime.extras?.[0].timing.kind).toBe(
      'unknown'
    );
  });
});
