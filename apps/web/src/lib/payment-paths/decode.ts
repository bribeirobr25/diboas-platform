/**
 * The one runtime decoder of the engine's contract (Dot's review of #1205, point 1; docs #481 §4: an invalid enum is
 * rejected, never guessed). TypeScript types vanish at runtime, and Practice calls the engine through a bundle, so
 * every consumer goes through this: a wrong currency, mode, funding kind, amount state, provenance, timing or debt end
 * is a typed `invalidInput` refusal, never a silent "valid" or "unknown".
 */
import { CURRENCIES, PaymentPathsError, type Amount } from './money';
import { CONTRACT, type ExtraCost, type PathInput, type PaymentPathsInput } from './types';

const fail = (where: string, what: string): never => {
  throw new PaymentPathsError('invalidInput', `${where}: ${what}`);
};
const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const oneOf = <T extends string>(x: unknown, allowed: readonly T[], where: string): T =>
  typeof x === 'string' && (allowed as readonly string[]).includes(x)
    ? (x as T)
    : fail(where, `must be one of ${allowed.join(', ')}`);

function amount(x: unknown, where: string): Amount {
  if (!isObject(x)) return fail(where, 'an amount must be an object');
  const state = oneOf(x.state, ['known', 'unknown', 'excluded'] as const, `${where}.state`);
  if (state !== 'known') return { state };
  if (typeof x.value !== 'number') fail(`${where}.value`, 'a known amount needs a number');
  const provenance = oneOf(
    x.provenance,
    ['quoted', 'illustrative', 'estimated'] as const,
    `${where}.provenance`
  );
  return { state, value: x.value as number, provenance };
}

function month(x: unknown, where: string): number {
  return typeof x === 'number' ? x : fail(where, 'a month must be a number');
}

function extra(x: unknown, where: string): ExtraCost {
  if (!isObject(x)) return fail(where, 'an extra cost must be an object');
  if (!isObject(x.timing)) return fail(`${where}.timing`, 'must be an object');
  const kind = oneOf(
    x.timing.kind,
    ['month', 'approximateMonth', 'unknown'] as const,
    `${where}.timing.kind`
  );
  const timing =
    kind === 'unknown' ? { kind } : { kind, month: month(x.timing.month, `${where}.timing.month`) };
  const fundedBy =
    x.fundedBy === undefined
      ? undefined
      : oneOf(x.fundedBy, ['startingMoney', 'income'] as const, `${where}.fundedBy`);
  return { amount: amount(x.amount, `${where}.amount`), timing, ...(fundedBy ? { fundedBy } : {}) };
}

function path(x: unknown, where: string): PathInput {
  if (!isObject(x)) return fail(where, 'a path must be an object');
  const months = x.months === 'unknown' ? 'unknown' : month(x.months, `${where}.months`);
  if (x.repeatsConfirmed !== undefined && typeof x.repeatsConfirmed !== 'boolean')
    fail(`${where}.repeatsConfirmed`, 'must be true or false');
  if (!isObject(x.funding)) return fail(`${where}.funding`, 'must be an object');
  const fk = oneOf(
    x.funding.kind,
    ['startingMoney', 'income', 'incomePerMonth', 'unknown'] as const,
    `${where}.funding.kind`
  );
  const funding =
    fk === 'incomePerMonth'
      ? {
          kind: fk,
          value:
            typeof x.funding.value === 'number'
              ? x.funding.value
              : fail(`${where}.funding.value`, 'must be a number'),
        }
      : { kind: fk };
  if (x.extras !== undefined && !Array.isArray(x.extras)) fail(`${where}.extras`, 'must be a list');
  let debtEnd: PathInput['debtEnd'];
  if (x.debtEnd !== undefined) {
    if (!isObject(x.debtEnd)) return fail(`${where}.debtEnd`, 'must be an object');
    const dk = oneOf(
      x.debtEnd.kind,
      ['settles', 'principalOnly', 'unknown'] as const,
      `${where}.debtEnd.kind`
    );
    debtEnd =
      dk === 'principalOnly'
        ? { kind: dk, balance: amount(x.debtEnd.balance, `${where}.debtEnd.balance`) }
        : { kind: dk };
  }
  return {
    upfront: amount(x.upfront, `${where}.upfront`),
    payment: amount(x.payment, `${where}.payment`),
    months,
    ...(x.repeatsConfirmed !== undefined
      ? { repeatsConfirmed: x.repeatsConfirmed as boolean }
      : {}),
    extras: ((x.extras as unknown[] | undefined) ?? []).map((e, i) =>
      extra(e, `${where}.extras[${i}]`)
    ),
    funding: funding as PathInput['funding'],
    ...(debtEnd ? { debtEnd } : {}),
  };
}

/** Decodes an untrusted input into the engine's contract, or refuses it with `invalidInput`. */
export function decodeInput(x: unknown): PaymentPathsInput {
  if (!isObject(x)) return fail('input', 'must be an object');
  if (x.contract !== CONTRACT) fail('contract', `must be ${CONTRACT}`);
  return {
    contract: CONTRACT,
    currency: oneOf(x.currency, CURRENCIES, 'currency'),
    mode: oneOf(x.mode, ['purchase', 'debt'] as const, 'mode'),
    available: amount(x.available, 'available'),
    horizon: month(x.horizon, 'horizon'),
    now: path(x.now, 'now'),
    overTime: path(x.overTime, 'overTime'),
  };
}
