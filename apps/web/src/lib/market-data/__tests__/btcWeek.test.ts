/**
 * BTC-WEEK-1 · Bitcoin's weekly price is two finished Fridays from our own store, or nothing
 * (docs #368, PR W). The workflow's own `run:` scripts are executed under GitHub's shell flags;
 * nothing under apps/web/data is written.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BTC_WEEK_PATH,
  assertBtcWeek,
  buildBtcWeek,
  weekPriceFor,
} from '../../../../scripts/market-refresh/lib/btc-week.mjs';
import { publishBtcWeek } from '../../../../scripts/market-data/publish-btc-week.mjs';

const REPO = path.join(__dirname, '../../../../../..');
const SCRIPTS = path.join(REPO, 'apps/web/scripts');
const WORKFLOW = fs.readFileSync(
  path.join(REPO, '.github/workflows/market-refresh-weekly.yml'),
  'utf8'
);
const COMMIT = 'a'.repeat(40);
const TUESDAY = Date.parse('2027-01-12T02:07:00Z');
const row = (date: string, close: string, source = 'coinmetrics') => ({ date, close, source });
const ROWS = [
  row('2026-12-31', '49000'),
  row('2027-01-01', '50000.004'),
  row('2027-01-07', '46000'),
  row('2027-01-08', '45000.126'),
  row('2027-01-09', '47000'),
];
const build = (rows = ROWS, nowMs = TUESDAY) => buildBtcWeek(rows, { nowMs, storeCommit: COMMIT });
const swap = (date: string, next: object[]) => ROWS.flatMap((r) => (r.date === date ? next : [r]));

const dirs: string[] = [];
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'btc-week-')));
  dirs.push(dir);
  return dir;
};
afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function storeWith(rows: Array<ReturnType<typeof row>>) {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'daily'));
  const lines = rows.map((r) => `${r.date},,,,${r.close},${r.source}`);
  fs.writeFileSync(
    path.join(dir, 'daily/btc.csv'),
    `date,open,high,low,close,source\n${lines.join('\n')}\n`
  );
  return dir;
}

describe('BTC-WEEK-1: the record', () => {
  it('should hold the last two finished Fridays, in cents, and nothing else', () => {
    const record = build();
    expect(record.from).toEqual({ date: '2027-01-01', usd: 50000 });
    expect(record.to).toEqual({ date: '2027-01-08', usd: 45000.13 });
    expect(Object.keys(record).sort()).toEqual(
      ['_comment', 'from', 'schema', 'source', 'store_commit', 'to'].sort()
    );
  });

  it('should not count a Friday before its UTC day has ended', () => {
    expect(() => build(ROWS, Date.parse('2027-01-08T23:59:59Z'))).toThrow(/2026-12-25/);
    expect(build(ROWS, Date.parse('2027-01-09T00:00:00Z')).to.date).toBe('2027-01-08');
  });

  it.each([
    ['the later Friday is missing', swap('2027-01-08', [])],
    ['the earlier Friday is missing', swap('2027-01-01', [])],
    ['a Friday is stored twice', swap('2027-01-08', [row('2027-01-08', '1'), ROWS[3]])],
    ['a price is empty', swap('2027-01-08', [row('2027-01-08', '')])],
    ['a price is zero', swap('2027-01-08', [row('2027-01-08', '0')])],
    ['a price is negative', swap('2027-01-01', [row('2027-01-01', '-5')])],
    ['a price is not a number', swap('2027-01-01', [row('2027-01-01', 'n/a')])],
    ['a price is infinite', swap('2027-01-01', [row('2027-01-01', 'Infinity')])],
    ['another source gave it', swap('2027-01-08', [row('2027-01-08', '45000', 'yahoo')])],
  ])('should refuse, never fill in, when %s', (_, rows) => {
    expect(() => build(rows as typeof ROWS)).toThrow(/btc-week/);
  });

  it('should refuse a store commit that is not a full sha', () => {
    expect(() => buildBtcWeek(ROWS, { nowMs: TUESDAY, storeCommit: 'abc' })).toThrow(
      /store_commit/
    );
  });
});

describe('BTC-WEEK-1: which edition may show it', () => {
  it('should give both dated prices and the change to its own edition', () => {
    const week = weekPriceFor(build(), TUESDAY);
    expect(week?.changePct).toBeCloseTo(-9.99974, 5);
    expect([week?.from.date, week?.to.date]).toEqual(['2027-01-01', '2027-01-08']);
  });

  it('should give the Wednesday retry the same week, and another week nothing', () => {
    expect(weekPriceFor(build(), TUESDAY + 86_400_000)).not.toBeNull();
    expect(weekPriceFor(build(), TUESDAY + 7 * 86_400_000)).toBeNull();
    expect(weekPriceFor(build(), TUESDAY - 7 * 86_400_000)).toBeNull();
  });

  const good = build();
  it.each([
    ['absent', undefined],
    ['null', null],
    ['a list', [good]],
    ['of another schema', { ...good, schema: 2 }],
    ['carrying an unknown field', { ...good, note: 'x' }],
    ['lacking a price', { ...good, from: { date: '2027-01-01' } }],
    ['with a price of zero', { ...good, to: { date: '2027-01-08', usd: 0 } }],
    ['with a price as text', { ...good, to: { date: '2027-01-08', usd: '45000' } }],
    ['six days apart', { ...good, from: { date: '2027-01-02', usd: 50000 } }],
    ['fourteen days apart', { ...good, from: { date: '2026-12-25', usd: 50000 } }],
  ])('should give no price, and not throw, when the file is %s', (_, record) => {
    expect(weekPriceFor(record, TUESDAY)).toBeNull();
  });

  it('should refuse a week that ends on another day than Friday', () => {
    const thursday = {
      ...good,
      from: { date: '2026-12-31', usd: 1 },
      to: { date: '2027-01-07', usd: 1 },
    };
    expect(() => assertBtcWeek(thursday)).toThrow(/not a Friday/);
  });
});

describe('BTC-WEEK-1: the file', () => {
  it('should be valid as committed, and belong to a week no later than the edition', () => {
    const record = JSON.parse(fs.readFileSync(BTC_WEEK_PATH, 'utf8'));
    expect(() => assertBtcWeek(record)).not.toThrow();
    const computed = JSON.parse(
      fs.readFileSync(path.join(path.dirname(BTC_WEEK_PATH), 'computed.json'), 'utf8')
    );
    expect(Date.parse(record.to.date)).toBeLessThan(Date.parse(computed.computed_at));
  });

  it('should leave an existing file untouched when a price is missing', () => {
    const out = path.join(tmp(), 'btc-week.json');
    fs.writeFileSync(out, 'before');
    const args = { storeCommit: COMMIT, nowMs: TUESDAY, out };
    expect(() => publishBtcWeek({ ...args, storeDir: storeWith(ROWS.slice(0, 3)) })).toThrow();
    expect(fs.readFileSync(out, 'utf8')).toBe('before');
    publishBtcWeek({ ...args, storeDir: storeWith(ROWS) });
    expect(JSON.parse(fs.readFileSync(out, 'utf8'))).toEqual(build());
  });

  it('should never be read by the code that computes the score', () => {
    const readers = fs
      .readdirSync(SCRIPTS, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.mjs'))
      .filter((f) => /btc-week/.test(fs.readFileSync(path.join(SCRIPTS, f), 'utf8')));
    expect(readers.sort()).toEqual([
      'market-data/publish-btc-week.mjs',
      'market-refresh/lib/btc-week.mjs',
    ]);
  });
});

describe('BTC-WEEK-1: the weekly run', () => {
  const NAME = "Copy Bitcoin's weekly price from the store";
  const step = (name: string) => {
    const start = WORKFLOW.indexOf(`- name: ${name}`);
    expect(start, `step "${name}" not found`).toBeGreaterThan(-1);
    const rest = WORKFLOW.slice(start);
    const next = rest.slice(1).search(/\n {6}(- (name|uses):|#)/);
    return next === -1 ? rest : rest.slice(0, next + 1);
  };
  const script = step(NAME)
    .split('run: |\n')[1]
    .replace(/^ {10}/gm, '');
  const run = (node: string) => {
    const dir = tmp();
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh\n${node}\n`, { mode: 0o755 });
    const out = path.join(dir, 'output');
    fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
      encoding: 'utf8',
      env: {
        NODE_ENV: 'test',
        PATH: `${bin}:${process.env.PATH ?? ''}`,
        GITHUB_OUTPUT: out,
        RUNNER_TEMP: dir,
        STORE_COMMIT: COMMIT,
      },
    });
    return { status: r.status, stdout: r.stdout, output: fs.readFileSync(out, 'utf8') };
  };

  it('should run only when the store was read, before the refresh computes anything', () => {
    expect(step(NAME)).toContain("if: steps.store.outputs.ok == 'true'");
    expect(WORKFLOW.indexOf(`- name: ${NAME}`)).toBeLessThan(
      WORKFLOW.indexOf('- name: Refresh pipeline')
    );
  });

  it('should pass the store and its commit, and hand on the note', () => {
    const r = run('echo "$*"');
    expect(r.status).toBe(0);
    expect(r.output).toMatch(
      new RegExp(
        `^note=\\S*publish-btc-week\\.mjs --store \\S+/analytics/market --store-commit ${COMMIT}\n$`
      )
    );
  });

  it('should warn and go on when no price could be written', () => {
    const r = run('echo refused >&2; exit 1');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^::warning::no confirmed weekly Bitcoin price/);
    expect(r.output).toBe('');
  });

  it('should say in the PR body which of the two it was', () => {
    const body = step('Compose PR body');
    expect(body).toContain('BTC_WEEK_NOTE: ${{ steps.btcweek.outputs.note }}');
    const line = body.split('\n').find((l) => l.includes('BTC_WEEK_NOTE:-'));
    const say = (note: string) => {
      const file = path.join(tmp(), 'body.md');
      const env = { NODE_ENV: 'test' as const, PATH: process.env.PATH, BODY: file };
      spawnSync('bash', ['-c', line ?? 'exit 1'], { env: { ...env, BTC_WEEK_NOTE: note } });
      return fs.readFileSync(file, 'utf8').trim();
    };
    expect(say("Bitcoin's weekly price: 1 to 2.")).toBe("- Bitcoin's weekly price: 1 to 2.");
    expect(say('')).toMatch(/^- No confirmed weekly Bitcoin price this run/);
  });
});
