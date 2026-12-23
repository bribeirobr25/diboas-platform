/** Types for `check.mjs`, which stays plain JavaScript so the workflow can run it uninstalled. */
export interface RateLeg {
  projects: string[];
  symbol: string;
  chain: string;
  warn?: number;
  limit?: number;
}
export interface CheckResult {
  level: 'OK' | 'WARN' | 'FAIL';
  what: string;
  detail: string;
}
export const POOLS_URL: string;
export const PROTOCOLS_URL: string;
export const STORED_DAYS_URL: string;
export const RPC_URLS: string[];
export const MIN_HISTORY_DAYS: number;
export const APP_TIMEOUT_MS: number;
export const APP_CURRENT_WAIT_MS: number;
export const SKY_MAX_DAYS: number;
export const LEGS: Record<'skySsr' | 'aaveV3' | 'compoundV3' | 'sanctumInf' | 'jito', RateLeg>;
export const toPercent: Record<'skySsr' | 'aaveV3' | 'compoundV3', (raw: bigint) => number>;
export function pickPool(pools: readonly unknown[], leg: RateLeg): { apy: number } | null;
export function historyProblem(body: unknown, now: number, needsBase?: boolean): string | null;
export function storedDaysProblem(body: unknown, now: number): string | null;
export function readWord(hex: unknown, n: number): bigint;
export function checkRateSources(io: {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}): Promise<CheckResult[]>;
export function report(results: CheckResult[]): string;
