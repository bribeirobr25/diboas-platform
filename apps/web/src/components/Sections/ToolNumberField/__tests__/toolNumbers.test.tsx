/**
 * TOOL-NUMBERS-1 (register 5.820): the calculators read and write numbers the way the page's language does. Five run
 * here with their real catalogues, engines and snapshot; the source scan at the end covers all of them.
 *
 * @vitest-environment happy-dom
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ComponentType } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createIntl, IntlProvider } from 'react-intl';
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

// The headline counts up to its amount, unless the reader prefers less motion.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('reduce'),
  addEventListener: () => {},
  removeEventListener: () => {},
}));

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
    text: () => plain(container),
    /** Text by element, so that a label does not run into the number after it. */
    pieces: () =>
      [...container.querySelectorAll('*')]
        .map((e) =>
          [...e.childNodes]
            .filter((n) => n.nodeType === 3)
            .map((n) => n.textContent)
            .join('')
        )
        .join(' | ')
        .replace(/\u00a0|\u202f/g, ' '),
    /** What stands below the fields: the results of card fees, idle cash and time to target. */
    results: () => container.querySelector('[class*="inputsRow"]')!.nextElementSibling!,
  };
}

const plain = (element: Element) => (element.textContent ?? '').replace(/\u00a0|\u202f/g, ' ');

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

  it('should bring up a keyboard with a decimal sign, except for whole years', async () => {
    const page = await show(tool, 'de');
    const years = FIELDS.find(([name, , key]) => name === tool && key === 'years')?.[1];
    page.fields().forEach((field, i) => {
      expect(field.inputMode).toBe(i === years ? 'numeric' : 'decimal');
    });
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

/** Worked out by hand; none depends on this week's market data. */
describe('the result below the fields', () => {
  it('should follow every field of card fees', async () => {
    const page = await show('card-fees', 'de');
    const type = (...values: string[]) => values.forEach((value, i) => page.type(i, value));
    type('100.000', '2,5', '50');
    // 2.5% of 100,000 a month, of 50 a payment; a year of it less our own 0.48%.
    for (const amount of ['2.500 €', '1,25 €', '24.240 €'])
      expect(plain(page.results())).toContain(amount);
    type('200.000', '2,5', '50');
    for (const amount of ['5.000 €', '1,25 €', '48.480 €'])
      expect(plain(page.results())).toContain(amount);
    type('200.000', '1,5', '30');
    for (const amount of ['3.000 €', '0,45 €', '24.480 €'])
      expect(plain(page.results())).toContain(amount);
  });

  it('should follow every field of idle cash', async () => {
    const page = await show('idle-cash', 'de');
    // The bank's side: 10,000 at 10%, a year at a time.
    const seen = [
      ['10.000', '10', '1', '11.000 €'],
      ['20.000', '10', '1', '22.000 €'],
      ['20.000', '20', '1', '24.000 €'],
      ['20.000', '20', '2', '28.800 €'],
    ].map(([cash, rate, years, bank]) => {
      [cash, rate, years].forEach((value, i) => page.type(i, value));
      expect(plain(page.results())).toContain(bank);
      return page.results().querySelector('[class*="heroBlock"]')?.textContent;
    });
    expect(new Set(seen).size).toBe(3);
  });

  it.each([
    ['en', '0 months'],
    ['pt-BR', '0 meses'],
    ['es', '0 meses'],
    ['de', '0 Monate'],
  ] as const)('should count no month as many in %s', async (at, none) => {
    for (const tool of ['time-to-target', 'emergency-fund']) {
      const messages = await loadPageNamespaces(at, [`tools-${tool}`]);
      const { formatMessage } = createIntl({ locale: at, messages });
      const say = (months: number) =>
        formatMessage({ id: `tools-${tool}.output.monthsLabel` }, { months });
      expect(say(0)).toBe(none);
      expect(say(2)).toBe(none.replace('0', '2'));
      expect(say(1)).not.toBe(none.replace('0', '1'));
    }
  });

  it('should follow every field of time to target', async () => {
    const page = await show('time-to-target', 'de');
    // Few months, so no rate changes their number.
    for (const [target, start, contribution, months] of [
      ['1.200', '0', '200', 6],
      ['1.600', '0', '200', 8],
      ['1.600', '1.000', '200', 3],
      ['1.600', '1.000', '300', 2],
    ] as const) {
      [target, start, contribution].forEach((value, i) => page.type(i, value));
      expect(plain(page.results()).match(/\d+(?= Monate)/g)).toEqual(Array(4).fill(`${months}`));
      expect(plain(page.results())).toContain(`${target} €`);
    }
  });

  it.each(FIELDS.filter(([tool]) => !/history|currency/.test(tool)))(
    '%s, field %i: should be hidden as a whole while unclear',
    async (tool, i) => {
      const page = await show(tool, 'pt-BR');
      expect(page.results().className).not.toContain('aiting');
      page.type(i, 'x');
      expect(page.results().className).toContain('waiting');
    }
  );

  it.each([
    ['idle-cash', 0],
    ['time-to-target', 2],
  ] as const)('should hide the dollar value of an unclear amount in %s', async (tool, i) => {
    const page = await show(tool, 'de');
    const badge = () => page.container.querySelector('[class*="usdEquivalent"]')!;
    expect(badge().closest('[class*="waiting"]')).toBeNull();
    page.type(i, 'x');
    expect(badge().closest('[class*="waiting"]')).not.toBeNull();
  });

  it.each([
    ['ToolNumberField/ToolNumberField', 'waiting'],
    ['CurrencyDepreciationCalculator/CurrencyDepreciationCalculator', 'outputWaiting'],
    ['AssetHistoryCalculator/AssetHistoryCalculator', 'waiting'],
  ])('should be hidden by the styles of %s', (file, name) => {
    const css = readFileSync(
      path.resolve(process.cwd(), `src/components/Sections/${file}.module.css`),
      'utf8'
    );
    const rules = [...css.matchAll(new RegExp(`(?<![\\w-])\\.${name}\\s*\\{([^}]*)\\}`, 'g'))];
    expect(rules.map((rule) => rule[1]).join()).toMatch(/visibility:\s*hidden/);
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
    for (const typed of ['.', ',', '%', '2,9x', '-1']) {
      page.type(field.index, typed);
      expect(signature()).toBeNull();
    }
  });

  it.each(PERCENT)('should take a long $tool rate, up to its limit', async (field) => {
    const page = await show(field.tool, 'de');
    page.type(field.index, '0,12345');
    expect(signature()).toMatchObject({ [field.key]: 0.12345 });
    page.type(field.index, '1000');
    expect(page.waiting()).toBe(0);
    expect(Number(page.fields()[field.index].value)).toBeLessThanOrEqual(50);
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
    page.type(index, '0');
    expect(page.waiting()).toBeGreaterThan(0);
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
  /** A number written the way another language does it. */
  const FOREIGN: Record<(typeof LOCALES)[number], RegExp> = {
    en: /\d\.\d{3}(?!\d)|\d,\d{1,2}(?!\d)|\d ?€/g,
    'pt-BR': /\d,\d{3}(?!\d)|\d\.\d{1,2}(?!\d)|R\$\d/g,
    es: /\d,\d{3}(?!\d)|\d\.\d{1,2}(?!\d)|€ ?\d/g,
    de: /\d,\d{3}(?!\d)|\d\.\d{1,2}(?!\d)|€ ?\d/g,
  };
  const DATES = /\b\d{1,2}\.\d{1,2}\.\d{4}\b|\b\d{1,2}\. (?=\p{L})/gu;
  const foreign = (text: string, at: (typeof LOCALES)[number]) =>
    text.replace(DATES, '').match(FOREIGN[at]);

  it.each(NAMES.flatMap((tool) => LOCALES.map((at) => [tool, at] as const)))(
    'should write every number of %s as %s does',
    async (tool, at) => {
      const page = await show(tool, at);
      expect(foreign(page.pieces(), at)).toBeNull();
      page.type(0, at === 'en' ? '12,345.67' : '12.345,67');
      if (tool === 'card-fees' || tool === 'idle-cash') page.type(1, '12.5');
      expect(page.waiting()).toBe(0);
      expect(foreign(page.pieces(), at)).toBeNull();
    }
  );

  // docs #452: "$1,441" reads as one and a half in three of the languages.
  it.each([
    ['pt-BR', /US\$ \d\.\d{3}(?!\d)/g],
    ['es', /(?<![\d.])(\d{4}|\d\d\.\d{3}) US\$/g],
    ['de', /\d\.\d{3} \$/g],
  ] as const)('should write the dollars since 2010 as %s does', async (at, dollars) => {
    const page = await show('currency-depreciation', at);
    page.type(0, '10.000');
    fireEvent.click(screen.getAllByRole('tab')[1]);
    expect(page.pieces().match(dollars)).toHaveLength(2);
    expect(foreign(page.pieces(), at)).toBeNull();
  });

  it('should write the bank rate so when the bank earns more', async () => {
    const page = await show('idle-cash', 'pt-BR');
    page.type(1, '18.5');
    expect((page.text().match(/18,50%/g) ?? []).length).toBeGreaterThan(1);
  });

  it('should notice a number of another language', () => {
    for (const [at, text] of [
      ['de', '€1,234'],
      ['de', '2.9%'],
      ['es', '€2.90'],
      ['pt-BR', 'R$1,234'],
      ['pt-BR', '12.5%'],
      ['en', '1.234 €'],
      ['en', '2,9%'],
    ] as const)
      expect(foreign(text, at), text).not.toBeNull();
    expect(foreign('1.234,50 € seit 1.12.2026', 'de')).toBeNull();
  });

  it('should write a gain or a loss with its sign', async () => {
    const page = await show('asset-history', 'de');
    // A whole number has no decimal: this week's data decides.
    expect(page.text()).toMatch(/[+-]\d[\d.]*(,\d)?%/);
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
      /Calculator|ToolNumberField|ToolPanel|ToolExample|ResultMoment/.test(file) &&
      /(?<!stories|test|\.d)\.tsx?$/.test(file)
  );
  const offences = (source: string) =>
    stripComments(source).match(
      /\btype(=["']|=\{[^}]*["']|: ["'])number["']|\.toFixed\((?!0\))|\.toPrecision\(|\.toLocaleString\(|Intl\.NumberFormat\((\)|["'])|\bformat(Number|Percent|Currency)\([^;]*?, ["']en|\bconst \w+(: \w+)? = ["']en(-US)?["']/g
    ) ?? [];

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
    expect(offences("const usdLocale: SupportedLocale = 'en';")).toHaveLength(1);
    expect(offences("const where = 'en-US';")).toHaveLength(1);
    expect(offences('<input type="number" />')).toHaveLength(1);
    expect(offences("<input type={'number'} />")).toHaveLength(1);
    expect(offences("<input type={isRate ? 'number' : 'text'} />")).toHaveLength(1);
    expect(offences("const props = { type: 'number' };")).toHaveLength(1);
    expect(offences('rate.toFixed(2)')).toHaveLength(1);
    expect(offences('rate.toPrecision(3)')).toHaveLength(1);
    expect(offences('new Intl.NumberFormat().format(rate)')).toHaveLength(1);
    expect(offences("new Intl.NumberFormat('en-US').format(rate)")).toHaveLength(1);
    expect(offences("formatPercent(rate, 'en')")).toHaveLength(1);
    expect(offences('formatPercent(rate, locale)')).toEqual([]);
    expect(offences('// rate.toFixed(2)\nloss.toFixed(0)')).toEqual([]);
  });
});
