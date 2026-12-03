/**
 * ETF-COLLECT-1 · the ETF collection's workflow and git steps (plan MP-5 §3.1–§3.3, §3.5).
 *
 * Requirements:
 *  - triggers: the six schedules and a call only; no manual, push or pull-request trigger
 *    (decision A-5: CC never dispatches a collection); every schedule maps to one mode;
 *  - secrets: the provider keys only in the pull step, the store token only in the clone and
 *    commit steps; a caller must pass all three; the job reads the main-only environment;
 *  - the public log: no artifact, no step summary, no `set -x`;
 *  - commit A is pushed before the summary is computed, and the summary pins that commit;
 *    a rejected push is rebased and re-guarded; a changed summary is refused (real git);
 *  - COLLECT-WATCH-1's ETF job: a run since Saturday and a summary run since Tuesday.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { etfCollectWatch } from '../../../../scripts/market-data/collect-watch.mjs';

// js-yaml ships no types: required as in geniusControlsGrow.test.ts
const yaml = require('js-yaml') as { load: (text: string) => unknown };

const REPO = path.resolve(__dirname, '../../../../../..');
const WF_TEXT = fs.readFileSync(
  path.join(REPO, '.github/workflows/market-etf-collect.yml'),
  'utf8'
);
const WATCHDOG_TEXT = fs.readFileSync(
  path.join(REPO, '.github/workflows/market-data-collect-watchdog.yml'),
  'utf8'
);
type Step = {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  if?: string;
  id?: string;
};
type Job = {
  steps: Step[];
  environment?: string;
  concurrency?: { group: string; 'cancel-in-progress': boolean };
  'timeout-minutes'?: number;
  if?: string;
};
const WF = yaml.load(WF_TEXT) as {
  on: Record<string, unknown> & { schedule: { cron: string }[] };
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
};
const JOB = WF.jobs.collect;
const step = (name: string) => {
  const s = JOB.steps.find((x) => x.name === name);
  expect(s, `step "${name}"`).toBeDefined();
  return s!;
};
const CRONS = WF.on.schedule.map((s) => s.cron);
const TIMEOUT = 30_000;
const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

describe('ETF-COLLECT-1: triggers, secrets and the public log', () => {
  it('should run on its six schedules and a call only (A-5: never dispatched)', () => {
    expect(Object.keys(WF.on).sort()).toEqual(['schedule', 'workflow_call']);
    expect(CRONS).toEqual([
      '41 22 * * 6',
      '41 5 * * 1',
      '41 11 * * 1',
      '41 23 * * 1',
      '47 6 * * 2',
      '47 6 * * 3',
    ]);
  });

  it('should require every secret it reads from a caller, and declare a validated mode input', () => {
    const call = WF.on.workflow_call as {
      inputs: Record<string, { required: boolean; type: string }>;
      secrets: Record<string, { required: boolean }>;
      outputs: Record<string, unknown>;
    };
    expect(call.inputs).toEqual({
      mode: expect.objectContaining({ required: true, type: 'string' }),
    });
    expect(Object.entries(call.secrets)).toEqual([
      ['MARKET_DATA_TOKEN', { required: true }],
      ['CRYPTOETF_API_KEY', { required: true }],
      ['SOSOVALUE_API_KEY', { required: true }],
    ]);
    expect(Object.keys(call.outputs).sort()).toEqual([
      'eligible',
      'ledger_commit',
      'status',
      'summary_path',
    ]);
  });

  it('should read the main-only environment, one run at a time, with read-only repository access', () => {
    expect(WF.permissions).toEqual({ contents: 'read' });
    expect(JOB.environment).toBe('market-data');
    expect(JOB.concurrency).toEqual({ group: 'market-etf-collect', 'cancel-in-progress': false });
    expect(JOB['timeout-minutes']).toBe(15);
  });

  it('should put the provider keys in the pull step only, and the token in the clone and commits only', () => {
    const keyed = (re: RegExp) =>
      JOB.steps.filter((s) => re.test(JSON.stringify(s))).map((s) => s.name);
    expect(keyed(/secrets\.(CRYPTOETF|SOSOVALUE)_API_KEY/)).toEqual(['Pull both providers']);
    expect(keyed(/secrets\.MARKET_DATA_TOKEN/)).toEqual([
      'Check out diboas-analytics',
      'Commit the pull',
      'Commit the summary',
    ]);
    // the collector never runs git: no git call in a step that holds the provider keys
    expect(step('Pull both providers').run).not.toMatch(/\bgit\b/);
  });

  it('should print nothing to an artifact, the step summary or a shell trace', () => {
    const steps = JSON.stringify(JOB.steps);
    expect(steps).not.toMatch(/upload-artifact|GITHUB_STEP_SUMMARY|set -x|set -o xtrace/);
    expect(steps).not.toMatch(/persist-credentials: true/);
  });

  it('should push the pull (commit A) before computing the summary, and delete the clone last', () => {
    const names = JOB.steps.map((s) => s.name ?? s.uses);
    const at = (n: string) => names.indexOf(n);
    expect(at('Commit the pull')).toBeLessThan(at('Compute the weekly summary'));
    expect(at('Compute the weekly summary')).toBeLessThan(at('Commit the summary'));
    expect(names.at(-1)).toBe('Delete the store clone');
    expect(step('Compute the weekly summary').env).toMatchObject({
      LEDGER_COMMIT: '${{ steps.ledger.outputs.commit }}',
    });
    expect(step('Delete the store clone').if).toBe('always()');
  });
});

describe('ETF-COLLECT-1: each store writer keeps to its own folder (plan MP-5 §3.3)', () => {
  /** Every commit-guard call in a file, comment lines removed. */
  const guardCalls = (rel: string) =>
    fs
      .readFileSync(path.join(REPO, rel), 'utf8')
      .split('\n')
      .filter(
        (l) => !/^\s*#/.test(l) && /commit-guard\.mjs|"\$GUARD"/.test(l) && !/^\s*GUARD=/.test(l)
      );

  it('should scope every guard call of the ETF commit to market/etf/', () => {
    const calls = guardCalls('apps/web/scripts/market-data/etf-commit.sh');
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(c).toMatch(/ --only market\/etf\/( |$)/);
  });

  it('should keep every guard call of the store collection out of market/etf/', () => {
    const calls = guardCalls('.github/workflows/market-data-collect.yml');
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(c).toMatch(/ --except market\/etf\/( |$)/);
  });
});

describe('ETF-COLLECT-1: the mode step', () => {
  const runMode = (env: Record<string, string>) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-mode-'));
    roots.push(dir);
    const out = path.join(dir, 'out');
    fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['-c', step('Decide the mode').run!], {
      encoding: 'utf8',
      env: {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        GITHUB_OUTPUT: out,
        REF: 'refs/heads/main',
        ...env,
      } as NodeJS.ProcessEnv,
    });
    return { status: r.status, out: fs.readFileSync(out, 'utf8'), log: r.stdout + r.stderr };
  };

  it('should map every schedule to exactly one mode, and the slot to the schedule', () => {
    const modes = CRONS.map((c) => runMode({ SCHEDULE: c }));
    expect(modes.map((m) => m.status)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(modes.map((m) => /mode=(\w+)/.exec(m.out)?.[1])).toEqual([
      'pull',
      'pull',
      'pull',
      'pull',
      'final',
      'fallback',
    ]);
    CRONS.forEach((c, i) => expect(modes[i].out).toContain(`slot=${c}\n`));
  });

  it("should take a call's mode, and refuse a pull by call, a bad mode, an unknown schedule and a branch", () => {
    expect(runMode({ IN_MODE: 'final' }).out).toBe('mode=final\nslot=call\n');
    expect(runMode({ IN_MODE: 'fallback' }).status).toBe(0);
    const refused: Record<string, string>[] = [
      { IN_MODE: 'pull' },
      { IN_MODE: 'final;x' },
      { IN_MODE: '' },
      { SCHEDULE: '0 0 * * *' },
      { SCHEDULE: '47 6 * * 2', REF: 'refs/heads/feature' },
    ];
    for (const env of refused) {
      const r = runMode(env);
      expect(r.status, JSON.stringify(env)).not.toBe(0);
      expect(r.out).toBe('');
    }
  });
});

describe('ETF-COLLECT-1: the commits (real git, local bare repository)', () => {
  const git = (cwd: string, ...a: string[]) =>
    execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: 'pipe' }).trim();
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid'];

  /** A store with a market/ folder, a clone where the workflow runs, and a second writer. */
  function setup() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-git-'));
    roots.push(root);
    fs.mkdirSync(path.join(root, 'apps/web'), { recursive: true });
    fs.symlinkSync(path.join(REPO, 'apps/web/scripts'), path.join(root, 'apps/web/scripts'));
    const bare = path.join(root, 'store.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
    const seed = path.join(root, 'seed');
    execFileSync('git', ['clone', '-q', bare, seed], { stdio: 'pipe' });
    fs.mkdirSync(path.join(seed, 'market/etf/summary/2026-12-04'), { recursive: true });
    fs.writeFileSync(path.join(seed, 'market/etf/runs.jsonl'), '{"event":"started"}\n');
    fs.writeFileSync(path.join(seed, 'market/etf/summary/2026-12-04/a.json'), '{}\n');
    fs.mkdirSync(path.join(seed, 'market/daily'), { recursive: true });
    fs.writeFileSync(path.join(seed, 'market/daily/btc.csv'), 'date,close\n');
    git(seed, 'add', '-A');
    git(seed, ...id, 'commit', '-q', '-m', 'seed');
    git(seed, 'push', '-q', 'origin', 'HEAD:main');
    const analytics = path.join(root, 'analytics');
    execFileSync('git', ['clone', '-q', bare, analytics], { stdio: 'pipe' });
    // like GitHub's runners: no git identity unless the step sets one
    fs.writeFileSync(path.join(root, '.gitconfig'), '[user]\n\tuseConfigOnly = true\n');
    return { root, bare, seed, analytics };
  }

  const runStep = (root: string, name: string, env: Record<string, string> = {}) => {
    const out = path.join(root, '.out');
    fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['-c', step(name).run!], {
      cwd: root,
      encoding: 'utf8',
      env: {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        HOME: root,
        GIT_CONFIG_NOSYSTEM: '1',
        TOKEN: 'wt-stand-in',
        MODE: 'final',
        GITHUB_OUTPUT: out,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_RUN_ID: '1',
        ...env,
      } as NodeJS.ProcessEnv,
    });
    return { status: r.status, log: r.stdout + r.stderr, out: fs.readFileSync(out, 'utf8') };
  };

  it(
    'should push commit A, then pin it: the output commit is on main and holds the pull',
    () => {
      const { root, bare, analytics } = setup();
      fs.mkdirSync(path.join(analytics, 'market/etf/ledger'), { recursive: true });
      fs.writeFileSync(path.join(analytics, 'market/etf/ledger/2026-12.jsonl'), '{"a":1}\n');
      fs.appendFileSync(path.join(analytics, 'market/etf/runs.jsonl'), '{"event":"ended"}\n');
      const r = runStep(root, 'Commit the pull');
      expect(r.status, r.log).toBe(0);
      const commit = /commit=([0-9a-f]{40})/.exec(r.out)?.[1];
      const tree = /tree=([0-9a-f]{40})/.exec(r.out)?.[1];
      expect(commit).toBeDefined();
      expect(git(bare, 'rev-parse', 'main')).toBe(commit);
      expect(git(bare, 'rev-parse', `${commit}:market/etf/ledger`)).toBe(tree);
      expect(r.log).not.toMatch(/pushed=/);
      expect(git(bare, 'log', '-1', '--format=%an')).toBe('github-actions[bot]');
    },
    TIMEOUT
  );

  it(
    "should rebase onto another writer and re-guard, keeping both writers' files",
    () => {
      const { root, bare, seed, analytics } = setup();
      fs.appendFileSync(path.join(seed, 'market/daily/btc.csv'), '2026-12-12,1\n');
      git(seed, 'add', '-A');
      git(seed, ...id, 'commit', '-q', '-m', 'store collection');
      git(seed, 'push', '-q', 'origin', 'HEAD:main');
      fs.appendFileSync(path.join(analytics, 'market/etf/runs.jsonl'), '{"event":"ended"}\n');
      const r = runStep(root, 'Commit the pull');
      expect(r.log).toMatch(/push rejected \(attempt 1\)/);
      expect(r.status, r.log).toBe(0);
      const check = path.join(root, 'check');
      execFileSync('git', ['clone', '-q', bare, check], { stdio: 'pipe' });
      expect(fs.readFileSync(path.join(check, 'market/daily/btc.csv'), 'utf8')).toContain(
        '2026-12-12'
      );
      expect(fs.readFileSync(path.join(check, 'market/etf/runs.jsonl'), 'utf8')).toContain('ended');
    },
    TIMEOUT
  );

  it(
    'should refuse a changed summary and push nothing',
    () => {
      const { root, bare, analytics } = setup();
      const before = git(bare, 'rev-parse', 'main');
      fs.writeFileSync(path.join(analytics, 'market/etf/summary/2026-12-04/a.json'), '{"x":1}\n');
      const r = runStep(root, 'Commit the pull');
      expect(r.status).not.toBe(0);
      expect(r.out).toBe('');
      expect(git(bare, 'rev-parse', 'main')).toBe(before);
    },
    TIMEOUT
  );

  it(
    'should pin the current main when nothing is new (a fallback that only reads)',
    () => {
      const { root, bare } = setup();
      const r = runStep(root, 'Commit the pull', { MODE: 'fallback' });
      expect(r.status, r.log).toBe(0);
      expect(r.out).toContain(`commit=${git(bare, 'rev-parse', 'main')}\n`);
    },
    TIMEOUT
  );
});

describe('COLLECT-WATCH-1: the ETF collection ran this week (plan MP-5 §3.5)', () => {
  const WEDNESDAY_NIGHT = new Date('2026-12-16T23:05:00Z');
  const run = (
    createdAt: string,
    slot: string,
    conclusion: string | null = 'success',
    event = 'schedule'
  ) => ({
    createdAt,
    event,
    displayTitle: `Market ETF collection (${slot})`,
    status: 'completed',
    conclusion,
  });

  it('should pass with a weekend run and a final or fallback run since Tuesday, even a failed one', () => {
    for (const s of [
      run('2026-12-15T14:00:00Z', '47 6 * * 2', 'failure'),
      run('2026-12-16T09:00:00Z', '47 6 * * 3'),
    ])
      expect(
        etfCollectWatch({
          runs: [run('2026-12-13T06:00:00Z', '41 22 * * 6'), s],
          now: WEDNESDAY_NIGHT,
        }).ok
      ).toBe(true);
  });

  it('should fail with nothing since Saturday, or no summary run since Tuesday', () => {
    expect(etfCollectWatch({ runs: [], now: WEDNESDAY_NIGHT }).ok).toBe(false);
    expect(
      etfCollectWatch({ runs: [run('2026-12-06T06:00:00Z', '41 22 * * 6')], now: WEDNESDAY_NIGHT })
        .ok
    ).toBe(false);
    const weekendOnly = [
      run('2026-12-13T06:00:00Z', '41 22 * * 6'),
      run('2026-12-14T20:00:00Z', '41 11 * * 1'),
    ];
    const r = etfCollectWatch({ runs: weekendOnly, now: WEDNESDAY_NIGHT });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/no final or fallback run/);
    expect(r.reason).toMatch(/nothing is dispatched/);
  });

  it('should not count a cancelled, skipped or never-started run, nor a final run before Tuesday', () => {
    const base = run('2026-12-13T06:00:00Z', '41 22 * * 6');
    for (const c of ['cancelled', 'skipped', 'startup_failure'])
      expect(
        etfCollectWatch({
          runs: [base, run('2026-12-15T14:00:00Z', '47 6 * * 2', c)],
          now: WEDNESDAY_NIGHT,
        }).ok
      ).toBe(false);
    // last week's Tuesday run is before this Saturday
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-08T14:00:00Z', '47 6 * * 2')],
        now: WEDNESDAY_NIGHT,
      }).ok
    ).toBe(false);
    // a run the weekly refresh called counts only from MP-12: today every ETF run is scheduled
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-15T14:00:00Z', '47 6 * * 2', 'success', 'push')],
        now: WEDNESDAY_NIGHT,
      }).ok
    ).toBe(false);
  });

  it('should run the ETF job on Wednesday night only, and the store job on Sunday only', () => {
    const wd = yaml.load(WATCHDOG_TEXT) as {
      on: { schedule: { cron: string }[] };
      jobs: Record<string, Job>;
    };
    expect(wd.on.schedule.map((s) => s.cron)).toEqual(['0 23 * * 0', '0 23 * * 3']);
    expect(wd.jobs['assert-collection-ran'].if).toBe("github.event.schedule != '0 23 * * 3'");
    expect(wd.jobs['assert-etf-collection-ran'].if).toMatch(
      /github\.event\.schedule == '0 23 \* \* 3'/
    );
    const runStep = wd.jobs['assert-etf-collection-ran'].steps.at(-1)!.run!;
    expect(runStep).toContain('--workflow market-etf-collect.yml --branch main');
    expect(runStep).toContain('collect-watch.mjs --etf');
    // the run name carries the slot the watch matches on
    expect(WF_TEXT).toContain(
      "run-name: Market ETF collection (${{ github.event.schedule || 'call' }})"
    );
  });
});
