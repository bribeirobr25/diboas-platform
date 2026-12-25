/**
 * TOOL-NUMBERS-1 (register 5.820): every calculator reads and writes numbers the way the page's
 * language does. The five calculators run here with their real catalogues, engines and snapshot.
 *
 * @vitest-environment happy-dom
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ComponentType } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';
import type { SupportedLocale } from '@diboas/i18n/config';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { marketDataService } from '@/lib/market-data';
import {
  CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS,
  CURRENCY_DEPRECIATION_AMOUNT_BOUNDS,
  IDLE_CASH_BANK_YIELD_PCT_BOUNDS,
} from '@/lib/tools';
import { AssetHistoryCalculatorDefault } from '../../AssetHistoryCalculator/variants/Default/Default';
import { CardFeesCalculator } from '../../CardFeesCalculator/CardFeesCalculator';
import { CurrencyDepreciationCalculator } from '../../CurrencyDepreciationCalculator/CurrencyDepreciationCalculator';
import { IdleCashCalculator } from '../../IdleCashCalculator/IdleCashCalculator';
import { TimeToTargetCalculator } from '../../TimeToTargetCalculator/TimeToTargetCalculator';

let locale: SupportedLocale = 'en';
vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale }) }));
const measured = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: measured }));

const LOCALES = ['en', 'pt-BR', 'es', 'de'] as const;
const TOOLS = {
  'asset-history': AssetHistoryCalculatorDefault,
  'card-fees': CardFeesCalculator,
  'currency-depreciation': CurrencyDepreciationCalculator,
  'idle-cash': IdleCashCalculator,
  'time-to-target': TimeToTargetCalculator,
} satisfies Record<string, ComponentType>;
type Tool = keyof typeof TOOLS;
const NAMES = Object.keys(TOOLS) as Tool[];

async function show(tool: Tool, at: SupportedLocale) {
  locale = at;
  const [messages] = await Promise.all([
    loadPageNamespaces(at, ['common', 'tools-shared', 'learn-compound-interest', `tools-${tool}`]),
    marketDataService.get(),
  ]);
  const Calculator = TOOLS[tool];
  const { container } = render(
    <IntlProvider
      locale={at}
      messages={messages}
      onError={(e) => {
        throw e;
      }}
    >
      <Calculator />
    </IntlProvider>
  );
  const fields = () => screen.getAllByRole('textbox') as HTMLInputElement[];
  // The history series load after the first render.
  if (tool === 'asset-history') await vi.waitFor(() => expect(signature()).not.toBeNull());
  return {
    container,
    fields,
    type: (index: number, value: string) =>
      fireEvent.change(fields()[index], { target: { value } }),
    leave: (index: number) => fireEvent.blur(fields()[index]),
    waiting: () => container.querySelectorAll('[class*="aiting"], [class*="gone"]').length,
    text: () => (container.textContent ?? '').replace(/\u00a0|\u202f/g, ' '),
  };
}

/** What the calculator says it has computed. While a field holds no usable number: nothing, or the last clear one. */
const signature = () => {
  const last = measured.mock.lastCall?.[2] as string | null | undefined;
  return last ? JSON.parse(last.slice(last.indexOf('{'))) : null;
};

const expectNothingNew = (last: unknown) => expect(signature() ?? last).toEqual(last);

afterEach(() => {
  cleanup();
  measured.mockClear();
});

const AMOUNT: Record<Tool, string> = {
  'asset-history': 'amount',
  'card-fees': 'monthlyVolume',
  'currency-depreciation': 'amount',
  'idle-cash': 'idleCash',
  'time-to-target': 'target',
};

describe.each(NAMES)('%s: the amount', (tool) => {
  it.each(LOCALES)('should read grouped thousands as thousands in %s', async (at) => {
    const page = await show(tool, at);
    page.type(0, at === 'en' ? '2,700' : '2.700');
    expect(signature()).toMatchObject({ [AMOUNT[tool]]: 2700 });
    page.type(0, at === 'en' ? '2,700.50' : '2.700,50');
    expect(signature()).toMatchObject({ [AMOUNT[tool]]: 2700.5 });
  });

  it('should hide the result of an unclear amount and explain it once the field is left', async () => {
    const page = await show(tool, 'de');
    expect(page.waiting()).toBe(0);
    const before = signature();
    page.type(0, '2.70');
    expect(page.waiting()).toBeGreaterThan(0);
    expectNothingNew(before);
    expect(screen.queryByRole('alert')).toBeNull();
    page.leave(0);
    const alert = screen.getByRole('alert');
    const field = page.fields()[0];
    expect(alert.textContent).toContain('1.500,50');
    expect(field.value).toBe('2.70');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(alert.id);
    page.type(0, '2.700');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(page.waiting()).toBe(0);
  });

  it('should name every field and point only at texts that exist', async () => {
    const page = await show(tool, 'en');
    page.type(0, 'abc');
    page.leave(0);
    for (const field of page.fields()) {
      expect(field.labels?.[0]?.textContent).toBeTruthy();
      for (const id of field.getAttribute('aria-describedby')?.split(' ') ?? []) {
        expect(document.getElementById(id)).toBeTruthy();
      }
    }
  });
});

/** Every field: where it stands, what it changes and the most it takes. */
const FIELDS: [Tool, number, string, number][] = [
  ['asset-history', 0, 'amount', 1_000_000],
  ['card-fees', 0, 'monthlyVolume', 1_000_000_000],
  ['card-fees', 1, 'processorFeePct', CARD_FEES_PROCESSOR_FEE_PCT_BOUNDS.max],
  ['card-fees', 2, 'avgTransactionAmount', 1_000_000_000],
  ['currency-depreciation', 0, 'amount', CURRENCY_DEPRECIATION_AMOUNT_BOUNDS.max],
  ['currency-depreciation', 1, 'years', 40],
  ['idle-cash', 0, 'idleCash', 1_000_000_000],
  ['idle-cash', 1, 'bankYieldPct', IDLE_CASH_BANK_YIELD_PCT_BOUNDS.max],
  ['idle-cash', 2, 'years', 40],
  ['time-to-target', 0, 'target', 100_000_000],
  ['time-to-target', 1, 'initialAmount', 100_000_000],
  ['time-to-target', 2, 'contribution', 1_000_000],
];

describe('every field on its own', () => {
  it('should list every field there is', async () => {
    for (const tool of NAMES) {
      const page = await show(tool, 'de');
      expect(page.fields()).toHaveLength(FIELDS.filter(([name]) => name === tool).length);
      cleanup();
    }
  });

  it.each(FIELDS)('%s, field %i: should change %s alone, up to %i', async (tool, i, key, max) => {
    const page = await show(tool, 'de');
    const before = signature();
    page.type(i, '7');
    expect(signature()).toEqual({ ...before, [key]: 7 });
    page.type(i, max > 999 ? '9999999999' : '999');
    expect(signature()).toEqual({ ...before, [key]: max });
    expect(page.fields()[i].value).toBe(String(max));
  });

  it.each(FIELDS)('%s, field %i: should hold the result back while unclear', async (tool, i) => {
    const page = await show(tool, 'de');
    const before = signature();
    page.type(i, 'x');
    expectNothingNew(before);
    expect(page.waiting()).toBeGreaterThan(0);
  });
});

describe('percentages and years', () => {
  const PERCENT = [
    { tool: 'card-fees', index: 1, key: 'processorFeePct' },
    { tool: 'idle-cash', index: 1, key: 'bankYieldPct' },
  ] as const;
  it.each(PERCENT)('should read a comma and a dot alike in $tool', async ({ tool, index, key }) => {
    for (const at of LOCALES) {
      const page = await show(tool, at);
      for (const typed of ['2.9', '2,9', '2,9 %']) {
        page.type(index, '1');
        page.type(index, typed);
        expect(signature()).toMatchObject({ [key]: 2.9 });
      }
      cleanup();
    }
  });

  it.each(PERCENT)('should read a $tool rate without its leading zero', async (field) => {
    const page = await show(field.tool, 'de');
    for (const typed of ['.5', ',5']) {
      page.type(field.index, '1');
      page.type(field.index, typed);
      expect(signature()).toMatchObject({ [field.key]: 0.5 });
      page.leave(field.index);
      expect(page.fields()[field.index].value).toBe(typed);
    }
    for (const typed of ['.', ',', '%']) {
      page.type(field.index, typed);
      expect(signature()).toBeNull();
    }
  });

  it.each(PERCENT)('should bring the last $tool rate back when left empty', async (field) => {
    const page = await show(field.tool, 'de');
    page.type(field.index, '1,25');
    page.type(field.index, '');
    expect(signature()).toBeNull();
    page.leave(field.index);
    expect(page.fields()[field.index].value).toBe('1,25');
    expect(signature()).toMatchObject({ [field.key]: 1.25 });
    expect(page.waiting()).toBe(0);
  });

  it.each([
    { tool: 'currency-depreciation', index: 1 },
    { tool: 'idle-cash', index: 2 },
  ] as const)('should take whole years up to 40 in $tool', async ({ tool, index }) => {
    const page = await show(tool, 'en');
    page.type(index, '12');
    expect(signature()).toMatchObject({ years: 12 });
    page.type(index, '2.5');
    expect(page.waiting()).toBeGreaterThan(0);
    expectNothingNew({ ...signature(), years: 12 });
    page.leave(index);
    expect(page.fields()[index].value).toBe('12');
    page.type(index, '400');
    expect(page.fields()[index].value).toBe('40');
    expect(signature()).toMatchObject({ years: 40 });
  });

  it('should not let the hidden years field hold back the past', async () => {
    const page = await show('currency-depreciation', 'pt-BR');
    page.type(1, '');
    expect(page.waiting()).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('tab')[1]);
    expect(page.fields()).toHaveLength(1);
    expect(page.waiting()).toBe(0);
    expect(signature()).not.toBeNull();
  });

  it('should warn about a fee of 29 and tie the warning to the field', async () => {
    const page = await show('card-fees', 'en');
    page.type(1, '29');
    const ids = page.fields()[1].getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    expect(ids.every((id) => document.getElementById(id))).toBe(true);
  });
});

describe('results in the page language', () => {
  it.each(NAMES)('should write no English decimals in German in %s', async (tool) => {
    const page = await show(tool, 'de');
    // A dot is followed by three digits in German, except in a date or a version.
    expect(page.text().match(/\d+\.\d{1,2}(?!\d)\s?(%|Jahre|Monate)/g)).toBeNull();
  });

  it('should write a gain or a loss with its sign', async () => {
    const page = await show('asset-history', 'de');
    expect(page.text()).toMatch(/[+-]\d[\d.]*,\d%/);
  });

  it.each(LOCALES)('should write years with one decimal in %s', async (at) => {
    const page = await show('time-to-target', at);
    expect(page.text()).toMatch(at === 'en' ? /\d\.\d (years|yrs)/ : /\d,\d (anos|años|Jahre)/);
  });
});

/** The next calculator must not bring the old field or the old decimals back. */
describe('the source of every calculator', () => {
  const SECTIONS = path.resolve(process.cwd(), 'src/components/Sections');
  const files = readdirSync(SECTIONS, { recursive: true, encoding: 'utf8' }).filter(
    (file) =>
      /Calculator|ToolNumberField|ToolPanel/.test(file) && /(?<!stories|test)\.tsx$/.test(file)
  );
  const offences = (source: string) =>
    stripComments(source).match(/type=["'{]+number|\.toFixed\((?!0\))|\.toLocaleString\(/g) ?? [];

  it('should hold every calculator', () => {
    for (const tool of ['AssetHistory', 'CardFees', 'CompoundInterest', 'CurrencyDepreciation'])
      expect(files.some((file) => file.startsWith(`${tool}Calculator`))).toBe(true);
    for (const tool of [
      'EmergencyFund',
      'IdleCash',
      'InflationImpact',
      'MoneyJobs',
      'TimeToTarget',
    ])
      expect(files.some((file) => file.startsWith(`${tool}Calculator`))).toBe(true);
  });

  it.each(files)('should use no number input and no English decimals in %s', (file) => {
    expect(offences(readFileSync(path.join(SECTIONS, file), 'utf8'))).toEqual([]);
  });

  it('should notice the old ways', () => {
    expect(offences('<input type="number" />')).toHaveLength(1);
    expect(offences("<input type={'number'} />")).toHaveLength(1);
    expect(offences('rate.toFixed(2)')).toHaveLength(1);
    expect(offences('// rate.toFixed(2)\nloss.toFixed(0)')).toEqual([]);
  });
});
