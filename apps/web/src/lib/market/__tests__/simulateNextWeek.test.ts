/**
 * The next-week simulator's clock, arguments and lock (register 5.1094, plan v2 §2.7).
 *
 * The simulator placed next week's ETF data at the ledger's last anchor plus a week, while the
 * weekly run uses the most recent Friday on or before its own clock. With real refused weeks above
 * the ledger (2026-11-20 and 11-27) it re-played 11-20, and scenario E went red on a correct
 * pipeline. These tests hold the one shared Friday rule, the scenario anchor built on it, the
 * argument check, and the lock that makes a killed run visible and undoable.
 *
 * Lives OUTSIDE `src/lib/market-data` and `src/lib/analytics-sdk` (the weekly workflow's blocking
 * step): it checks code, never this week's data, so it runs in every PR's CI and not in the
 * weekly gate. No network (every child process stubs it and fails on a request). Git writes only
 * inside temporary repositories; the --help test reads the real checkout's status, to prove that
 * nothing changed.
 *
 *   pnpm --filter web exec vitest run src/lib/market/__tests__/simulateNextWeek.test.ts
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripComments } from '@diboas/test-support';
import { etfSnapshotAnchor } from '../../../../scripts/market-refresh/lib/etf-flows.mjs';
import {
  MONTHLY_PRICES_PATH,
  REPO_ROOT,
  SHARED_DIR,
} from '../../../../scripts/market-refresh/lib/paths.mjs';
import {
  createLock,
  isRunCreated,
  lockState,
  manifestOf,
  recoverFromLock,
  releaseLock,
  simulatorAlive,
} from '../../../../scripts/market-refresh/lib/sim-lock.mjs';
import {
  ETF_MODES,
  SIM_EXIT,
  SimSetupError,
  assertEtfMode,
  expectedEtfWeek,
  finalExitCode,
  finishRun,
  handleLock,
  isInterrupt,
  nextScenarioAnchor,
  parseArgs,
  writableRel,
} from '../../../../scripts/market-refresh/simulate-next-week.mjs';

const SCRIPTS = path.resolve(__dirname, '../../../../scripts/market-refresh');
const SIMULATOR = path.join(SCRIPTS, 'simulate-next-week.mjs');
const RUN = path.join(SCRIPTS, 'run.mjs');
const ETF_FLOWS = path.join(SCRIPTS, 'lib/etf-flows.mjs');
const KEYS = ['A', 'B', 'C', 'E', 'F', 'H', 'I', 'J', 'G', 'D'];
/** Every child here is bounded well inside its test's own limit (the 5.741 rule). */
const CHILD_MS = 25_000;
const TEST_MS = 30_000;
/** Loaded first in a child: any network request is counted and refused. */
const NO_NETWORK = [
  "import net from 'node:net';",
  "const refuse = () => { process.stderr.write('UNEXPECTED-NETWORK\\n'); throw new Error('network refused'); };",
  'net.Socket.prototype.connect = refuse;',
  'globalThis.fetch = async () => refuse();',
].join('\n');
const NO_NETWORK_IMPORT = `data:text/javascript,${encodeURIComponent(NO_NETWORK)}`;

/** One week, Monday 2026-11-30 to Sunday 2026-12-06, and the Friday each day belongs to. */
const WEEK: Array<[string, string]> = [
  ['2026-11-30T12:00:00Z', '2026-11-27'],
  ['2026-12-01T12:00:00Z', '2026-11-27'],
  ['2026-12-02T02:52:00Z', '2026-11-27'],
  ['2026-12-03T23:59:59.999Z', '2026-11-27'],
  ['2026-12-04T00:00:00Z', '2026-12-04'],
  ['2026-12-04T23:59:59.999Z', '2026-12-04'],
  ['2026-12-05T06:00:00Z', '2026-12-04'],
  ['2026-12-06T18:00:00Z', '2026-12-04'],
];

/** The body of a top-level function, comments stripped. */
function functionBody(file: string, name: string): string {
  const src = stripComments(fs.readFileSync(file, 'utf8'), 'x.js');
  const start = src.indexOf(`function ${name}(`);
  expect(start, `function ${name} not found in ${path.basename(file)}`).toBeGreaterThan(-1);
  const end = src.indexOf('\n}\n', start);
  return src.slice(start, end);
}

describe('etfSnapshotAnchor: the most recent Friday on or before the clock, in UTC', () => {
  it.each(WEEK)('should give %s the Friday %s', (now, friday) => {
    expect(etfSnapshotAnchor(new Date(now))).toBe(friday);
  });

  it('should cross a month and a year end when the 1st is a Thursday', () => {
    expect(etfSnapshotAnchor(new Date('2026-10-01T09:00:00Z'))).toBe('2026-09-25');
    expect(etfSnapshotAnchor(new Date('2026-01-01T09:00:00Z'))).toBe('2025-12-26');
  });

  it('should throw instead of never ending when the date is invalid', () => {
    expect(() => etfSnapshotAnchor(new Date('not a date'))).toThrow(TypeError);
    expect(() => etfSnapshotAnchor('2026-12-04' as unknown as Date)).toThrow(TypeError);
  });

  it(
    'should give the same Fridays when the machine is in another time zone',
    () => {
      // getDay in place of getUTCDay passes on a UTC machine: run the week in two zones far from it.
      const code = [
        `const { etfSnapshotAnchor } = await import(${JSON.stringify(pathToFileURL(ETF_FLOWS).href)});`,
        `const week = ${JSON.stringify(WEEK.map(([now]) => now))};`,
        'console.log(JSON.stringify(week.map((n) => etfSnapshotAnchor(new Date(n)))));',
      ].join('\n');
      for (const tz of ['Pacific/Kiritimati', 'America/Sao_Paulo']) {
        const started = Date.now();
        const res = spawnSync(
          process.execPath,
          ['--import', NO_NETWORK_IMPORT, '--input-type=module', '-e', code],
          {
            env: { PATH: process.env.PATH ?? '', TZ: tz, NODE_ENV: 'test' },
            encoding: 'utf8',
            timeout: CHILD_MS,
          }
        );
        const ms = Date.now() - started;
        expect(res.status, `${tz}: ${res.stderr}`).toBe(0);
        expect(ms, `${tz} took ${ms} ms`).toBeLessThan(CHILD_MS);
        expect(res.stderr, `${tz}: unexpected network request`).not.toContain('UNEXPECTED-NETWORK');
        expect(JSON.parse(res.stdout), tz).toEqual(WEEK.map(([, friday]) => friday));
      }
    },
    TEST_MS
  );

  it('should take a Date from another realm and refuse anything that is not a date', () => {
    expect(etfSnapshotAnchor(vm.runInNewContext('new Date("2026-12-09T02:52:00Z")'))).toBe(
      '2026-12-04'
    );
    expect(() => etfSnapshotAnchor(Date.parse('2026-12-04') as unknown as Date)).toThrow(TypeError);
  });

  it("should be the weekly run's rule: run.mjs calls it and keeps no Friday arithmetic of its own", () => {
    const body = functionBody(RUN, 'maybeSnapshotEtfShares');
    expect(body).toContain('etfSnapshotAnchor(TODAY)');
    expect(body).not.toMatch(/getUTCDay|getDay\(|%\s*7/);
    const src = stripComments(fs.readFileSync(RUN, 'utf8'), 'x.js');
    expect(src).not.toMatch(/while\s*\([^)]*getUTCDay\(\)\s*!==\s*5/);
  });
});

describe("nextScenarioAnchor: where a collecting scenario puts next week's ETF data", () => {
  // The state on main on 2026-12-02: the ledger ends 11-13, two real refusals sit above it.
  const ledger = [{ anchor: '2026-11-06' }, { anchor: '2026-11-13' }];
  const attempts = [{ anchor: '2026-11-20' }, { anchor: '2026-11-27' }];

  it("should place the 2026-12-02 state's next week at the clock's Friday, 2026-12-04", () => {
    // computed_at 2026-12-02T02:52Z moved seven days on
    expect(nextScenarioAnchor({ computedAt: '2026-12-09T02:52:00Z', ledger, attempts })).toEqual({
      anchor: '2026-12-04',
      outcome: 'collect',
    });
  });

  it("should refuse the old rule's week (ledger + 7 = 11-20) as a setup error, never a red scenario", () => {
    // a clock whose Friday is 11-20 is what the old rule produced from this state
    expect(() =>
      nextScenarioAnchor({ computedAt: '2026-11-23T02:52:00Z', ledger, attempts })
    ).toThrow(SimSetupError);
  });

  // A complete record: every fund has its share count (isCompleteSnapshot).
  const complete = (anchor: string) => ({
    anchor,
    funds: { AAA: { shares: 1, price: 1 }, BBB: { shares: 2, price: 1 } },
  });

  it('should report a week the ledger holds complete as already recorded, as the run finds it', () => {
    const recorded = [...ledger, complete('2026-12-04')];
    expect(
      nextScenarioAnchor({ computedAt: '2026-12-09T02:52:00Z', ledger: recorded, attempts })
    ).toEqual({ anchor: '2026-12-04', outcome: 'already-recorded' });
  });

  it('should report a week holding an incomplete record apart: the run refuses it (exit 21)', () => {
    const held = [...ledger, { anchor: '2026-12-04', funds: { AAA: { shares: null, price: 1 } } }];
    expect(
      nextScenarioAnchor({ computedAt: '2026-12-09T02:52:00Z', ledger: held, attempts })
    ).toEqual({ anchor: '2026-12-04', outcome: 'incomplete-record' });
  });

  it('should collect again a week whose only attempt was refused, as a real retry does', () => {
    const refused = [...attempts, { anchor: '2026-12-04' }];
    expect(
      nextScenarioAnchor({ computedAt: '2026-12-09T02:52:00Z', ledger, attempts: refused })
    ).toEqual({ anchor: '2026-12-04', outcome: 'collect' });
  });

  it('should collect when no attempt was ever refused', () => {
    expect(
      nextScenarioAnchor({ computedAt: '2026-11-24T06:17:00Z', ledger, attempts: [] }).outcome
    ).toBe('collect');
  });

  it('should be what advance() uses, with no anchor arithmetic of its own', () => {
    const body = functionBody(SIMULATOR, 'advance');
    expect(body).toContain('nextScenarioAnchor(');
    expect(body).toContain('assertEtfMode(');
    expect(body).not.toMatch(/etfDays|getUTCDay|%\s*7/);
    // The one place the ETF week is set, and from nothing but the shared rule's answer. The old
    // rule came back in one line (`shiftDay(rows.at(-1).anchor, 7)`) past a narrower check.
    expect(body.match(/\bnextAnchor\s*=/g)).toHaveLength(1);
    expect(body).toMatch(/\bnextAnchor\s*=\s*placed\.anchor\s*;/);
    expect(body).not.toMatch(/shiftDay\([^)]*\b(rows|ledger|base)\b/);
  });
});

describe("scenario E's own expected week", () => {
  it('should agree with etfSnapshotAnchor on every weekday and hour, worked out apart from it', () => {
    for (let h = 0; h < 7 * 24; h += 5) {
      const iso = new Date(Date.UTC(2026, 10, 30, h, 17)).toISOString();
      expect(expectedEtfWeek(iso), iso).toBe(etfSnapshotAnchor(new Date(iso)));
    }
  });

  it('should not call the shared rule it checks', () => {
    expect(functionBody(SIMULATOR, 'expectedEtfWeek')).not.toContain('etfSnapshotAnchor');
    expect(functionBody(SIMULATOR, 'assertRefusalAndRetry')).toContain('expectedEtfWeek(');
  });
});

describe('the ETF mode of a simulated run', () => {
  it.each(ETF_MODES)('should accept %s', (mode) => {
    expect(assertEtfMode(mode)).toBe(mode);
  });

  it('should refuse a missing or unknown mode', () => {
    expect(() => assertEtfMode(undefined)).toThrow(/etf must be one of/);
    expect(() => assertEtfMode(7)).toThrow(/etf must be one of/);
    expect(() => assertEtfMode('complete')).toThrow(/etf must be one of/);
  });
});

describe('parseArgs: the arguments, checked before anything is touched', () => {
  it('should accept every documented form, and a lone -- from pnpm', () => {
    expect(parseArgs([], KEYS)).toEqual({});
    expect(parseArgs(['--', '--scenario=E'], KEYS)).toEqual({ scenario: 'E' });
    expect(parseArgs(['--store=/x/market', '--recover', '--help'], KEYS)).toEqual({
      store: '/x/market',
      recover: true,
      help: true,
    });
  });

  it('should refuse an unknown argument, an unknown key and a repeated --scenario', () => {
    expect(parseArgs(['--scenaro=E'], KEYS).error).toMatch(/unknown argument/);
    expect(parseArgs(['E'], KEYS).error).toMatch(/unknown argument/);
    expect(parseArgs(['--store='], KEYS).error).toMatch(/unknown argument/);
    expect(parseArgs(['--scenario=Z'], KEYS).error).toMatch(/unknown scenario Z/);
    expect(parseArgs(['--scenario=A', '--scenario=B'], KEYS).error).toMatch(/repeated/);
  });

  it(
    'should exit 0 on --help and 2 on a bad argument, touching neither the data nor the lock',
    () => {
      const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: SCRIPTS,
        encoding: 'utf8',
      }).trim();
      const lock = path.resolve(
        repo,
        execFileSync('git', ['rev-parse', '--git-path', 'simulate-next-week.lock'], {
          cwd: repo,
          encoding: 'utf8',
        }).trim()
      );
      const lockBefore = fs.existsSync(lock);
      // Every place the simulator writes: the shared market data and the published monthly series.
      const watched = [path.dirname(SHARED_DIR), path.dirname(MONTHLY_PRICES_PATH)];
      const statusOf = () =>
        execFileSync('git', ['status', '--porcelain', '--', ...watched], {
          cwd: repo,
          encoding: 'utf8',
        });
      const statusBefore = statusOf();
      for (const [args, code] of [
        [['--help'], SIM_EXIT.ok],
        [['--bogus'], SIM_EXIT.args],
        [['--scenario=E', '--scenario=E'], SIM_EXIT.args],
      ] as Array<[string[], number]>) {
        const started = Date.now();
        // GIT_DIR names no repository: a run that wrongly gets past the arguments stops at its first
        // git call (the lock's path), before any data is touched. Without it, a broken argument check
        // ran every scenario here and the time limit killed it with the data changed (2026-12-04).
        const res = spawnSync(
          process.execPath,
          ['--import', NO_NETWORK_IMPORT, SIMULATOR, ...args],
          {
            cwd: repo,
            encoding: 'utf8',
            timeout: CHILD_MS,
            env: { ...process.env, GIT_DIR: path.join(os.tmpdir(), 'sim-test-no-such-git-dir') },
          }
        );
        expect(Date.now() - started).toBeLessThan(CHILD_MS);
        expect(res.status, `${args.join(' ')}: ${res.stderr}`).toBe(code);
        expect(res.stdout + res.stderr).toContain('usage:');
        expect(res.stderr, 'unexpected network request').not.toContain('UNEXPECTED-NETWORK');
      }
      expect(fs.existsSync(lock)).toBe(lockBefore);
      expect(statusOf()).toBe(statusBefore);
    },
    TEST_MS
  );
});

describe('the lock: a killed run is found, and undone only on --recover', () => {
  const tmps: string[] = [];
  const tmp = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-lock-'));
    tmps.push(d);
    return d;
  };
  afterEach(() => {
    for (const d of tmps.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  });
  const info = (head = 'h1') => ({ pid: 1, head, startedAt: 'now', manifest: [] });

  it('should create the lock once, whole, and refuse a second one', () => {
    const lockFile = path.join(tmp(), 'sim.lock');
    expect(createLock(lockFile, info())).toBe(true);
    expect(createLock(lockFile, info('h2'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(lockFile, 'utf8')).head).toBe('h1');
    expect(fs.readdirSync(path.dirname(lockFile))).toEqual(['sim.lock']);
  });

  it('should tell a run in progress from an interrupted one, and name an unreadable lock', () => {
    const dir = tmp();
    const lockFile = path.join(dir, 'sim.lock');
    expect(lockState(lockFile).state).toBe('none');
    createLock(lockFile, info());
    expect(lockState(lockFile, () => true).state).toBe('running');
    expect(lockState(lockFile, () => false).state).toBe('interrupted');
    fs.writeFileSync(lockFile, '{"pid":');
    expect(lockState(lockFile).state).toBe('corrupt');
    fs.writeFileSync(lockFile, '{"pid":"x","head":"h","manifest":[]}');
    expect(lockState(lockFile).state).toBe('corrupt');
    releaseLock(lockFile);
    expect(fs.existsSync(lockFile)).toBe(false);
  });

  /** A temporary repository standing in for the worktree: two shared files and one published file. */
  function repoFixture() {
    const root = tmp();
    const git = (...a: string[]) =>
      execFileSync('git', a, {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 't',
          GIT_AUTHOR_EMAIL: 't@example.invalid',
          GIT_COMMITTER_NAME: 't',
          GIT_COMMITTER_EMAIL: 't@example.invalid',
        },
      }).trim();
    fs.mkdirSync(path.join(root, 'shared'));
    fs.mkdirSync(path.join(root, 'published'));
    fs.writeFileSync(path.join(root, 'shared/computed.json'), '{"computed_at":"a"}\n');
    fs.writeFileSync(path.join(root, 'shared/ledger.jsonl'), '{"anchor":"2026-11-13"}\n');
    fs.writeFileSync(path.join(root, 'published/prices.json'), '{"m":1}\n');
    git('init', '-q');
    git('add', '.');
    git('commit', '-q', '-m', 'fixture');
    const head = git('rev-parse', 'HEAD');
    const files = ['shared/computed.json', 'shared/ledger.jsonl', 'published/prices.json'];
    const lockFile = path.join(root, '.git', 'sim.lock');
    const manifest = manifestOf(
      files.map((f) => path.join(root, f)),
      root
    );
    createLock(lockFile, { pid: 1, head, startedAt: 'now', manifest });
    const io = {
      lockFile,
      head,
      repoRoot: root,
      sharedRel: 'shared',
      allowed: (rel: string) => files.includes(rel) || path.dirname(rel) === 'shared',
      showHead: (rel: string) => execFileSync('git', ['show', `HEAD:${rel}`], { cwd: root }),
    };
    return { root, head, lockFile, io, lock: JSON.parse(fs.readFileSync(lockFile, 'utf8')) };
  }

  it("should restore every manifest file from HEAD, remove a scenario's file, verify, then drop the lock", () => {
    const { root, lockFile, io, lock } = repoFixture();
    fs.writeFileSync(path.join(root, 'shared/computed.json'), '{"computed_at":"simulated"}\n');
    fs.writeFileSync(path.join(root, 'published/prices.json'), '{"m":2}\n');
    fs.writeFileSync(path.join(root, 'shared/etf-snapshot-attempts.jsonl'), '{}\n');
    fs.writeFileSync(path.join(root, 'shared/.signals.json.4242.tmp'), 'half');
    const res = recoverFromLock({ ...io, lock });
    expect(res).toEqual({
      ok: true,
      rewritten: ['published/prices.json', 'shared/computed.json'],
      removed: ['shared/.signals.json.4242.tmp', 'shared/etf-snapshot-attempts.jsonl'].sort(),
    });
    expect(fs.readFileSync(path.join(root, 'shared/computed.json'), 'utf8')).toBe(
      '{"computed_at":"a"}\n'
    );
    expect(fs.readFileSync(path.join(root, 'published/prices.json'), 'utf8')).toBe('{"m":1}\n');
    expect(fs.readdirSync(path.join(root, 'shared')).sort()).toEqual([
      'computed.json',
      'ledger.jsonl',
    ]);
    expect(fs.existsSync(lockFile)).toBe(false);
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' })).toBe(
      ''
    );
  });

  it('should refuse, changing nothing, when HEAD moved since the run started', () => {
    const { root, lockFile, io, lock } = repoFixture();
    fs.writeFileSync(path.join(root, 'shared/computed.json'), 'changed');
    const res = recoverFromLock({ ...io, head: 'another', lock });
    expect(res.ok).toBe(false);
    expect(fs.readFileSync(path.join(root, 'shared/computed.json'), 'utf8')).toBe('changed');
    expect(fs.existsSync(lockFile)).toBe(true);
  });

  it("should refuse, changing nothing, when HEAD's file is not the one the run started from", () => {
    const { root, lockFile, io, lock } = repoFixture();
    fs.writeFileSync(path.join(root, 'shared/computed.json'), 'changed');
    const forged = {
      ...lock,
      manifest: lock.manifest.map((e: { path: string; sha256: string }) =>
        e.path === 'shared/ledger.jsonl' ? { ...e, sha256: '0'.repeat(64) } : e
      ),
    };
    expect(recoverFromLock({ ...io, lock: forged }).ok).toBe(false);
    expect(fs.readFileSync(path.join(root, 'shared/computed.json'), 'utf8')).toBe('changed');
    expect(fs.existsSync(lockFile)).toBe(true);
  });

  it('should refuse a lock that names a path outside what the run may write', () => {
    const { io, lock } = repoFixture();
    for (const p of ['../outside.json', '/etc/hosts', 'apps/web/package.json']) {
      const bad = { ...lock, manifest: [...lock.manifest, { path: p, sha256: 'a'.repeat(64) }] };
      expect(recoverFromLock({ ...io, lock: bad }).ok, p).toBe(false);
    }
  });

  it("should refuse, changing nothing, when the shared folder holds a folder or a person's file", () => {
    for (const stray of ['stray-folder', 'new-series.json', '.DS_Store']) {
      const { root, lockFile, io, lock } = repoFixture();
      fs.writeFileSync(path.join(root, 'shared/computed.json'), 'changed');
      if (stray === 'stray-folder') fs.mkdirSync(path.join(root, 'shared', stray));
      else fs.writeFileSync(path.join(root, 'shared', stray), 'theirs');
      const res = recoverFromLock({ ...io, lock });
      expect(res.ok, stray).toBe(false);
      expect(res.ok ? '' : res.reason, stray).toContain(`shared/${stray}`);
      expect(fs.readFileSync(path.join(root, 'shared/computed.json'), 'utf8')).toBe('changed');
      expect(fs.existsSync(path.join(root, 'shared', stray)), stray).toBe(true);
      expect(fs.existsSync(lockFile)).toBe(true);
    }
  });

  it('should name only what a run creates as removable', () => {
    for (const ok of [
      'etf-snapshot-attempts.jsonl',
      '.signals.json.4242.tmp',
      'computed.json.recover.tmp',
    ])
      expect(isRunCreated(ok), ok).toBe(true);
    for (const no of ['new-series.json', '.DS_Store', 'signals.json.tmp', 'notes.txt'])
      expect(isRunCreated(no), no).toBe(false);
  });

  it('should finish a recovery that was itself killed after writing its temporary file', () => {
    const { root, lockFile, io, lock } = repoFixture();
    fs.writeFileSync(path.join(root, 'shared/computed.json'), 'changed');
    fs.writeFileSync(path.join(root, 'shared/computed.json.recover.tmp'), 'half');
    expect(recoverFromLock({ ...io, lock }).ok).toBe(true);
    expect(fs.readdirSync(path.join(root, 'shared')).sort()).toEqual([
      'computed.json',
      'ledger.jsonl',
    ]);
    expect(fs.existsSync(lockFile)).toBe(false);
  });

  it('should keep the lock when a rewritten file does not match the manifest afterwards', () => {
    const { root, lockFile, io, lock } = repoFixture();
    fs.writeFileSync(path.join(root, 'shared/computed.json'), 'changed');
    // the rename that puts HEAD's copy in place does nothing: the check after the rewrite sees it
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation((from) => fs.rmSync(from));
    try {
      const res = recoverFromLock({ ...io, lock });
      expect(res.ok).toBe(false);
      expect(res.ok ? '' : res.reason).toMatch(/does not match the lock after recovery/);
    } finally {
      rename.mockRestore();
    }
    expect(fs.existsSync(lockFile)).toBe(true);
  });

  it('should refuse a .. path even where the allow-list would let it through', () => {
    const { io, lock } = repoFixture();
    const bad = {
      ...lock,
      manifest: [...lock.manifest, { path: 'shared/../outside.json', sha256: 'a'.repeat(64) }],
    };
    expect(recoverFromLock({ ...io, allowed: () => true, lock: bad }).ok).toBe(false);
  });

  it("should let recovery write only the run's own files in the real repository", () => {
    // Paths from the pipeline's own constants: this test names files, it never reads them.
    const rel = (abs: string) => path.relative(REPO_ROOT, abs);
    const shared = rel(SHARED_DIR);
    expect(writableRel(`${shared}/computed.json`)).toBe(true);
    expect(writableRel(`${shared}/etf-snapshot-attempts.jsonl`)).toBe(true);
    expect(writableRel(rel(MONTHLY_PRICES_PATH))).toBe(true);
    expect(writableRel(`${shared}/archive/x.json`)).toBe(false);
    expect(writableRel(`${path.dirname(shared)}/computed.json`)).toBe(false);
    expect(writableRel('apps/web/package.json')).toBe(false);
  });

  it('should count a live pid as a run only when it is the simulator, and a silent ps as one', () => {
    expect(
      simulatorAlive(
        process.pid,
        () => 'node apps/web/scripts/market-refresh/simulate-next-week.mjs'
      )
    ).toBe(true);
    expect(simulatorAlive(process.pid, () => 'node vitest')).toBe(false);
    expect(simulatorAlive(process.pid, () => null)).toBe(true);
    // pid 1 belongs to another user (EPERM): alive, so the command line decides
    expect(simulatorAlive(1, () => 'node simulate-next-week.mjs')).toBe(true);
    expect(simulatorAlive(1, () => '/sbin/launchd')).toBe(false);
    expect(simulatorAlive(0x3ffffffe, () => 'node simulate-next-week.mjs')).toBe(false);
    expect(simulatorAlive(-1)).toBe(false);
  });
});

describe('handleLock: what a start does with a lock left behind', () => {
  const tmps: string[] = [];
  afterEach(() => {
    for (const d of tmps.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  });
  /** A lock in a temporary folder, and a stand-in repository that records what was asked of it. */
  function setup(lock?: object | string) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-handle-'));
    tmps.push(dir);
    const lockFile = path.join(dir, 'sim.lock');
    if (lock !== undefined)
      fs.writeFileSync(lockFile, typeof lock === 'string' ? lock : JSON.stringify(lock));
    const out: string[] = [];
    const calls = { recover: 0 };
    const io = {
      alive: () => false,
      head: () => 'h1',
      changed: () => ' M apps/web/data/market/shared/computed.json',
      marketDiffers: () => true,
      recover: (file: string) => {
        calls.recover += 1;
        fs.rmSync(file);
        return { ok: true, rewritten: ['x'], removed: [] };
      },
      log: (m: string) => out.push(m),
      error: (m: string) => out.push(m),
    };
    return { lockFile, io, out, calls };
  }
  const left = { pid: 4242, head: 'h1', startedAt: 'then', manifest: [] };

  it('should go on with no lock, and say so on --recover', () => {
    const a = setup();
    expect(handleLock(a.lockFile, false, a.io)).toBeNull();
    expect(handleLock(a.lockFile, true, a.io)).toBe(SIM_EXIT.ok);
    expect(a.out.join('\n')).toMatch(/nothing to recover/);
  });

  it('should refuse while a run is in progress, naming the lock and the changed files', () => {
    for (const recover of [false, true]) {
      const a = setup(left);
      expect(handleLock(a.lockFile, recover, { ...a.io, alive: () => true })).toBe(SIM_EXIT.locked);
      expect(a.calls.recover).toBe(0);
      expect(fs.existsSync(a.lockFile)).toBe(true);
      expect(a.out.join('\n')).toContain(a.lockFile);
      expect(a.out.join('\n')).toContain('shared/computed.json');
    }
  });

  it('should refuse an interrupted run without --recover, keep the lock and touch nothing', () => {
    const a = setup(left);
    expect(handleLock(a.lockFile, false, a.io)).toBe(SIM_EXIT.locked);
    expect(a.calls.recover).toBe(0);
    expect(fs.existsSync(a.lockFile)).toBe(true);
    expect(a.out.join('\n')).toMatch(/--recover/);
    expect(a.out.join('\n')).toContain('shared/computed.json');
  });

  it('should recover an interrupted run only on --recover, at the same HEAD', () => {
    const a = setup(left);
    expect(handleLock(a.lockFile, true, a.io)).toBe(SIM_EXIT.ok);
    expect(a.calls.recover).toBe(1);
    const moved = setup(left);
    expect(handleLock(moved.lockFile, true, { ...moved.io, head: () => 'h2' })).toBe(
      SIM_EXIT.locked
    );
    expect(moved.calls.recover).toBe(0);
    expect(moved.out.join('\n')).toMatch(/DIFFERS/);
  });

  it('should keep the lock when the recovery stops', () => {
    const a = setup(left);
    const io = { ...a.io, recover: () => ({ ok: false, reason: "a person's file" }) };
    expect(handleLock(a.lockFile, true, io)).toBe(SIM_EXIT.locked);
    expect(fs.existsSync(a.lockFile)).toBe(true);
  });

  it('should refuse an unreadable lock, naming it, with or without --recover', () => {
    for (const recover of [false, true]) {
      const a = setup('{"pid":');
      expect(handleLock(a.lockFile, recover, a.io)).toBe(SIM_EXIT.locked);
      expect(a.calls.recover).toBe(0);
      expect(a.out.join('\n')).toContain(a.lockFile);
    }
  });
});

describe('the end of a run', () => {
  const run = (over: Partial<Parameters<typeof finishRun>[0]> = {}) => {
    const calls = { restore: 0, release: 0 };
    const out: string[] = [];
    const incomplete = finishRun({
      restore: () => {
        calls.restore += 1;
      },
      status: () => '',
      release: () => {
        calls.release += 1;
      },
      lockFile: '/x/sim.lock',
      log: (m: string) => out.push(m),
      error: (m: string) => out.push(m),
      ...over,
    });
    return { incomplete, calls, out };
  };

  it('should restore, then drop the lock when the data is clean', () => {
    const r = run();
    expect(r).toMatchObject({ incomplete: false, calls: { restore: 1, release: 1 } });
  });

  it('should keep the lock when the data is still changed, or the restore throws', () => {
    const dirty = run({ status: () => ' M shared/computed.json' });
    expect(dirty).toMatchObject({ incomplete: true, calls: { restore: 1, release: 0 } });
    expect(dirty.out.join('\n')).toContain('/x/sim.lock');
    const threw = run({
      restore: () => {
        throw new Error('EISDIR');
      },
    });
    expect(threw).toMatchObject({ incomplete: true, calls: { release: 0 } });
    expect(threw.out.join('\n')).toMatch(/restore itself failed: EISDIR/);
  });

  it('should give each outcome its own exit code, an incomplete restore first', () => {
    const none = { restoreIncomplete: false, interrupted: null, failures: [], notRun: [] };
    expect(finalExitCode(none)).toBe(SIM_EXIT.ok);
    expect(finalExitCode({ ...none, notRun: ['E'] })).toBe(SIM_EXIT.notRun);
    expect(finalExitCode({ ...none, notRun: ['E'], failures: ['A'] })).toBe(SIM_EXIT.failed);
    const stop = { signal: 'SIGINT', scenario: 'A' };
    expect(finalExitCode({ ...none, failures: ['A'], interrupted: stop })).toBe(
      SIM_EXIT.interrupted
    );
    expect(finalExitCode({ ...none, interrupted: stop, restoreIncomplete: true })).toBe(
      SIM_EXIT.restoreIncomplete
    );
  });

  it('should treat only a Ctrl-C as an interruption; a child killed for its output is a failure', () => {
    expect(isInterrupt({ signal: 'SIGINT' })).toBe(true);
    expect(isInterrupt({ signal: 'SIGTERM', code: 'ENOBUFS' })).toBe(false);
    expect(isInterrupt({ signal: 'SIGKILL' })).toBe(false);
    expect(isInterrupt({ status: 1 })).toBe(false);
    expect(isInterrupt(undefined)).toBe(false);
  });

  it('should wire them in main(): arguments first, the lock before any change, one end', () => {
    const main = functionBody(SIMULATOR, 'main');
    expect(main).not.toContain('process.exit(');
    expect(main.indexOf('parseArgs(')).toBeLessThan(main.indexOf('lockFilePath('));
    expect(main.indexOf('handleLock(')).toBeLessThan(main.indexOf('assertClean('));
    expect(main.indexOf('createLock(')).toBeLessThan(main.indexOf('for (const sc of'));
    expect(main).toMatch(/if \(isInterrupt\(err\)\)/);
    const fin = main.slice(main.lastIndexOf('finally {'));
    expect(fin).toMatch(/finishRun\(/);
    expect(fin.indexOf('finishRun(')).toBeLessThan(fin.indexOf("process.off('SIGINT'"));
    expect(main).toMatch(/process\.exitCode = finalExitCode\(/);
    const src = stripComments(fs.readFileSync(SIMULATOR, 'utf8'), 'x.js');
    // only inside main(): this module is imported by tests, which keep their default SIGINT
    expect(src.split("process.on('SIGINT'").length - 1).toBe(1);
  });
});
