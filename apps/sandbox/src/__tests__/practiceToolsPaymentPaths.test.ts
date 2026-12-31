/**
 * The Payment Paths engine as Practice receives it (plan L29 v6, owner decision C: "test the actual shared engine and
 * both consuming adapters"): the built bundle `packages/practice-tools/dist/tools.js` exposes
 * `diboasTools.paymentPaths`, and its results equal the website engine's for docs #481's reference cases. `open` and
 * `ids` stay as they were. Lane B's file (L29); announced to Lane A on docs #515 (8228177908).
 *
 * @vitest-environment happy-dom
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';

const REPO = join(__dirname, '../../../..');
const FILE = 'packages/practice-tools/dist/tools.js';
if (!existsSync(join(REPO, FILE)))
  throw new Error(`${FILE} is missing: run the tests through turbo (pnpm test), which builds it`);

type Amount = { state: 'known'; value: number; provenance: string } | { state: 'unknown' };
type Engine = {
  contract: number;
  compute: (input: unknown) => {
    now: Record<string, unknown>;
    overTime: Record<string, unknown> & { fullTotal: Amount; leftAtHorizon: Amount | null };
    difference: unknown;
  };
  holdOnly: (
    K: number,
    rate: { basis: string; rate: number },
    months: number,
    currency: string
  ) => number;
};
const tools = () =>
  (globalThis as unknown as { diboasTools: { ids: string[]; open: unknown; paymentPaths: Engine } })
    .diboasTools;

const k = (major: number) => ({
  state: 'known',
  value: Math.round(major * 100),
  provenance: 'illustrative',
});
const payNow = (price: number) => ({
  upfront: k(price),
  payment: k(0),
  months: 0,
  funding: { kind: 'startingMoney' },
});
const base = { contract: 1, currency: 'USD', mode: 'purchase', available: k(6000), horizon: 12 };

beforeAll(() => {
  runInThisContext(readFileSync(join(REPO, FILE), 'utf8'));
});

describe('the Payment Paths engine in the Practice bundle', () => {
  it('should add paymentPaths beside an unchanged open and the same calculators', () => {
    expect(tools().ids).toEqual(['emergency-fund', 'inflation-impact', 'money-jobs']);
    expect(typeof tools().open).toBe('function');
    expect(tools().paymentPaths.contract).toBe(1);
  });

  it('should give the reference results of docs #481 §5 through the bundle', () => {
    const r = tools().paymentPaths.compute({
      ...base,
      now: payNow(6000),
      overTime: { upfront: k(0), payment: k(550), months: 12, funding: { kind: 'income' } },
    });
    expect(r.overTime.fullTotal).toEqual(k(6600));
    expect(r.overTime.leftAtHorizon).toEqual(k(6000));
    expect(r.difference).toEqual({ basis: 'fullTerms', value: 60000 });
    const short = tools().paymentPaths.compute({
      ...base,
      now: payNow(6000),
      overTime: { upfront: k(0), payment: k(550), months: 12, funding: { kind: 'startingMoney' } },
    });
    expect(short.overTime.firstShortfall).toEqual({ month: 11, gap: 5000 });
    expect(short.overTime.leftAtHorizon).toBeNull();
    expect(
      [-0.05, 0, 0.05].map((rate) =>
        tools().paymentPaths.holdOnly(300000, { basis: 'annual', rate }, 12, 'USD')
      )
    ).toEqual([285000, 300000, 315000]);
  });

  it('should refuse a malformed call from Practice with a typed error, never a guess', () => {
    let code = '';
    try {
      tools().paymentPaths.compute({
        ...base,
        currency: 'XXX',
        now: payNow(1),
        overTime: payNow(1),
      });
    } catch (e) {
      code = (e as { code: string }).code;
    }
    expect(code).toBe('invalidInput');
  });
});
