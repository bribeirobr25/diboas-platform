import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const scripts = path.resolve(
  process.env.MARKET_AUDIT_SCRIPTS ?? path.join(__dirname, '../../../../../scripts/market-refresh')
);
export const load = (file: string) => import(pathToFileURL(path.join(scripts, file)).href);
export const locales = ['en', 'pt-BR', 'es', 'de'] as const;
const dirs: string[] = [];
/** A throw-away folder, removed by `cleanup`. */
export function sandbox() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'market-experiment-')));
  dirs.push(root);
  return { root };
}
export function cleanup() {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
}
export const sha = (p: string) =>
  fs.existsSync(p) ? createHash('sha256').update(fs.readFileSync(p)).digest('hex') : 'absent';

/** The public weekly ETF record, written out by hand: four full weeks to `friday`. */
export function etfWeek(friday: string, nets = [1, 1, 1, 1]) {
  const day = (offset: number) =>
    new Date(Date.parse(`${friday}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
  const positives = nets.filter((n) => n > 0).length;
  return {
    _comment:
      'Weekly ETF-01 input: aggregate estimated net flows, never per fund. Written ONLY by ' +
      'scripts/market-data/publish-etf-weekly.mjs from the market data store; do not hand-edit.',
    schema: 2,
    reference_week_end: friday,
    cutoff: `${day(4)}T05:00:00.000Z`,
    computed_at: `${day(4)}T05:01:00.000Z`,
    provider: 'cryptoetf',
    state: positives >= 3 ? 'ACTIVE' : 'INACTIVE',
    reason: null,
    positives,
    cross_check: 'unavailable',
    hold_for_review: false,
    weeks: nets.map((net_usd, i) => ({ friday: day(7 * (i - 3)), sessions: 5, net_usd })),
    last_week_daily: [-4, -3, -2, -1, 0].map((n) => ({
      session: day(n),
      net_usd: n === 0 ? nets[nets.length - 1] : 0,
    })),
    universe_version: '2026-01-01.1',
    store_commit: 'a'.repeat(40),
  };
}

/** Fresh other sources, while the caller independently controls ETF evidence. */
export function computed(at: string, etf: { id: string; anchor: string | null }) {
  const now = new Date(at);
  const monthly = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 10);
  const weekly = new Date(now);
  do weekly.setUTCDate(weekly.getUTCDate() - 1);
  while (weekly.getUTCDay() !== 5);
  return {
    computed_at: at,
    signals: [
      { id: 'BTC-01', anchor: monthly },
      { id: 'MAC-03', anchor: monthly },
      ...['MAC-01', 'MAC-02', 'REL-01', 'REL-03'].map((id) => ({
        id,
        anchor: weekly.toISOString().slice(0, 10),
      })),
      etf,
    ],
  };
}
