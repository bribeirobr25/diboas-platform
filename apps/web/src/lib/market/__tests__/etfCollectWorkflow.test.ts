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
import {
  ETF_SUMMARY_SLOTS,
  etfCollectWatch,
} from '../../../../scripts/market-data/collect-watch.mjs';
import { EXIT, main as etfCollectMain } from '../../../../scripts/market-data/etf-collect.mjs';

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
  with?: Record<string, unknown>;
  if?: string;
  id?: string;
  'timeout-minutes'?: number;
};
type Job = {
  steps: Step[];
  outputs?: Record<string, string>;
  environment?: string;
  concurrency?: { group: string; 'cancel-in-progress': boolean; queue?: string };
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
// the weekly refresh's own schedule (its `etf` job calls this workflow, plan MP-12 A2)
const REFRESH_CRONS = (
  yaml.load(
    fs.readFileSync(path.join(REPO, '.github/workflows/market-refresh-weekly.yml'), 'utf8')
  ) as { on: { schedule: { cron: string }[] } }
).on.schedule.map((s) => s.cron);
const REFRESH_TUESDAY = REFRESH_CRONS.find((c) => c.endsWith(' 2'));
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
      '11 0 * * 1',
      '11 6 * * 1',
      '11 13 * * 1',
      '17 1 * * 2',
      '17 1 * * 3',
    ]);
  });

  it('should schedule the final pull before the weekly refresh, and give the watchdog the same slots', () => {
    // F and F' are the crons the workflow maps to final and fallback (the mode test below
    // proves the mapping); the watchdog matches run names against exactly these strings.
    expect(ETF_SUMMARY_SLOTS).toEqual([CRONS[4], CRONS[5]]);
    const minuteOfWeek = (cron: string) => {
      const [m, h, , , d] = cron.split(' ').map(Number);
      return d * 1440 + h * 60 + m;
    };
    // cron times only: GitHub starts both hours late, so the runs' order is not guaranteed
    expect(REFRESH_CRONS.filter((c) => c.endsWith(' 2'))).toHaveLength(1);
    expect(minuteOfWeek(CRONS[4])).toBeLessThan(minuteOfWeek(REFRESH_TUESDAY as string));
  });

  it('should start the collector with every slot the workflow passes (its --slot check)', async () => {
    const modes = ['pull', 'pull', 'pull', 'pull', 'final', 'fallback'];
    for (const [i, cron] of CRONS.entries()) {
      const store = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-slot-'));
      roots.push(store);
      const quiet = () => {};
      const code = await etfCollectMain(
        ['--start', '--store', store, '--run-id', '1', '--mode', modes[i], '--slot', cron],
        { env: {}, log: quiet, out: quiet }
      );
      expect(code, cron).not.toBe(EXIT.args);
    }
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
    // each output from its own source: a swapped one would be told wrongly in the refresh PR
    expect(
      Object.fromEntries(
        Object.entries(call.outputs).map(([k, v]) => [k, (v as { value: string }).value])
      )
    ).toEqual(
      Object.fromEntries(
        ['status', 'summary_path', 'ledger_commit', 'eligible', 'health'].map((k) => [
          k,
          `\${{ jobs.collect.outputs.${k} }}`,
        ])
      )
    );
    expect(JOB.outputs).toEqual({
      status: '${{ steps.report.outputs.status }}',
      summary_path: '${{ steps.report.outputs.summary_path }}',
      ledger_commit: '${{ steps.report.outputs.ledger_commit }}',
      eligible: '${{ steps.report.outputs.eligible }}',
      health: '${{ steps.health.outcome }}',
    });
    expect(step("Health of the week's collection").id).toBe('health');
  });

  it('should read the main-only environment, one run at a time, with read-only repository access', () => {
    expect(WF.permissions).toEqual({ contents: 'read' });
    expect(JOB.environment).toBe('market-data');
    // queue: max keeps every waiting run (by default GitHub cancels an older pending one)
    expect(JOB.concurrency).toEqual({
      group: 'market-etf-collect',
      'cancel-in-progress': false,
      queue: 'max',
    });
    // the pull's own budget is 9 min (PULL_BUDGET_MS), its step 13, the job 30
    expect(step('Pull both providers')['timeout-minutes']).toBe(13);
    expect(JOB['timeout-minutes']).toBe(30);
  });

  it('should authenticate every step that runs git before its first git command', () => {
    const gitSteps = JOB.steps.filter((s) => /\bgit\b|etf-commit\.sh/.test(s.run ?? ''));
    expect(gitSteps.map((s) => s.name)).toEqual([
      'Check out diboas-analytics',
      'Commit the pull',
      'Commit the summary',
    ]);
    for (const s of gitSteps) {
      const lines = s.run!.split('\n').filter((l) => !/^\s*#/.test(l));
      const auth = lines.findIndex((l) =>
        /^\s*source apps\/web\/scripts\/market-data\/git-auth\.sh\s*$/.test(l)
      );
      const firstGit = lines.findIndex((l) => /\bgit\s|etf-commit\.sh/.test(l));
      expect(auth, s.name).toBeGreaterThanOrEqual(0);
      expect(auth, s.name).toBeLessThan(firstGit);
    }
  });

  it('should never force a push: one refspec, HEAD to main', () => {
    const sh = fs.readFileSync(
      path.join(REPO, 'apps/web/scripts/market-data/etf-commit.sh'),
      'utf8'
    );
    const pushes = sh.split('\n').filter((l) => /\bgit push\b/.test(l));
    expect(pushes).toEqual(['  if git push --quiet origin HEAD:main; then']);
    expect(sh).not.toMatch(/--force|\+HEAD|--mirror|--delete/);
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
    // the checkout keeps no credential, and no step turns that back on
    expect(JOB.steps[0].with?.['persist-credentials']).toBe(false);
    for (const s of JOB.steps) expect(s.with?.['persist-credentials'], s.name).not.toBe(true);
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
    // the runway check runs last, after everything is stored, and whatever happened before
    expect(names.at(-2)).toBe('Exchange calendar runway');
    expect(step('Exchange calendar runway').if).toBe('always()');
  });

  it('should never pull in a fallback run, and commit what was pulled even after a failure', () => {
    expect(step('Pull both providers').if).toBe("steps.mode.outputs.mode != 'fallback'");
    expect(step('Commit the pull').if).toBe("always() && steps.analytics.outcome == 'success'");
  });
});

describe('ETF-COLLECT-1: each store writer keeps to its own folder (plan MP-5 §3.3)', () => {
  /** Every commit-guard call in a file, comments (whole lines and trailing) removed. */
  const guardCalls = (rel: string) =>
    fs
      .readFileSync(path.join(REPO, rel), 'utf8')
      .split('\n')
      .map((l) => l.replace(/(^|\s)#.*$/, ''))
      .filter((l) => /commit-guard\.mjs|"\$GUARD"/.test(l) && !/^\s*GUARD=/.test(l));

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
    // a called run sees its CALLER's schedule (the weekly refresh's): the input decides
    expect(runMode({ SCHEDULE: REFRESH_TUESDAY as string, IN_MODE: 'final' }).out).toBe(
      'mode=final\nslot=call\n'
    );
    expect(runMode({ SCHEDULE: CRONS[4], IN_MODE: 'fallback' }).out).toBe(
      'mode=fallback\nslot=call\n'
    );
    const refused: Record<string, string>[] = [
      { IN_MODE: 'pull' },
      { IN_MODE: 'pull', SCHEDULE: CRONS[0] },
      { IN_MODE: 'final;x' },
      { IN_MODE: '' },
      { SCHEDULE: '0 0 * * *' },
      // a real final slot from a branch: refused by the main-only check, not the schedule
      { SCHEDULE: CRONS[4], REF: 'refs/heads/feature' },
      // a call from a branch, and refs that only look like main
      { IN_MODE: 'final', REF: 'refs/heads/feature' },
      { SCHEDULE: CRONS[4], REF: 'refs/tags/main' },
      { SCHEDULE: CRONS[4], REF: 'refs/heads/x-main' },
    ];
    for (const env of refused) {
      const r = runMode(env);
      expect(r.status, JSON.stringify(env)).not.toBe(0);
      expect(r.out).toBe('');
    }
  });
});

describe('ETF-COLLECT-1: what the run reports to a caller (audits 1 and 3, 2026-12-03)', () => {
  const PATH_OK = 'market/etf/summary/2026-12-11/2026-12-15T23-59-59.999Z.json';
  const SHA = 'a'.repeat(40);
  const report = (env: Record<string, string>) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-report-'));
    roots.push(dir);
    const out = path.join(dir, 'out');
    fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['-c', step('Report').run!], {
      encoding: 'utf8',
      env: {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        GITHUB_OUTPUT: out,
        PULL: '',
        MODE: 'final',
        LEDGER: 'success',
        SUMMARY: 'skipped',
        PUBLISH: 'skipped',
        SUMMARY_PATH: '',
        ELIGIBLE: '',
        LEDGER_COMMIT: SHA,
        ...env,
      } as NodeJS.ProcessEnv,
    });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    return Object.fromEntries(
      fs
        .readFileSync(out, 'utf8')
        .trim()
        .split('\n')
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])
    );
  };
  const published = { SUMMARY: 'success', PUBLISH: 'success', SUMMARY_PATH: PATH_OK };

  it('should report a pull run by its exit code, with no summary', () => {
    expect(report({ MODE: 'pull', PULL: '0' })).toMatchObject({
      status: 'complete',
      summary_path: '',
    });
    expect(report({ MODE: 'pull', PULL: '1' }).status).toBe('partial');
    expect(report({ MODE: 'pull', PULL: '3' }).status).toBe('failed');
    // a pull killed by its timeout writes no code
    expect(report({ MODE: 'pull', PULL: '' }).status).toBe('failed');
    expect(report({ MODE: 'pull', PULL: '0', LEDGER: 'failure' }).status).toBe('failed');
  });

  it("should keep the path of a published summary when the final run's own pull failed", () => {
    const r = report({ PULL: '3', ...published, ELIGIBLE: 'true' });
    expect(r).toEqual({
      status: 'failed',
      summary_path: PATH_OK,
      eligible: 'true',
      ledger_commit: SHA,
    });
    expect(report({ PULL: '0', ...published, ELIGIBLE: 'false' })).toMatchObject({
      status: 'complete',
      summary_path: PATH_OK,
      eligible: 'false',
    });
  });

  it('should fail a final or fallback run whose summary step or summary commit failed', () => {
    for (const mode of ['final', 'fallback'])
      for (const env of <Record<string, string>[]>[
        { SUMMARY: 'failure' },
        { SUMMARY: 'skipped' },
        { SUMMARY: 'success', PUBLISH: 'failure', SUMMARY_PATH: PATH_OK, ELIGIBLE: 'true' },
      ]) {
        const r = report({ MODE: mode, PULL: '0', ...env });
        expect(r.status, `${mode} ${JSON.stringify(env)}`).toBe('failed');
        expect(r.summary_path).toBe('');
        expect(r.eligible).toBe('');
      }
  });

  it('should call a fallback that found nothing to do complete, and blank a malformed value', () => {
    expect(
      report({ MODE: 'fallback', SUMMARY: 'success', PUBLISH: 'success', SUMMARY_PATH: '' })
    ).toMatchObject({ status: 'complete', summary_path: '', eligible: '' });
    const bad = report({
      PULL: '0',
      ...published,
      SUMMARY_PATH: 'market/etf/summary/../../x.json',
      ELIGIBLE: 'maybe',
      LEDGER_COMMIT: 'HEAD',
    });
    expect(bad).toMatchObject({ summary_path: '', eligible: '', ledger_commit: '' });
  });
});

describe('ETF-COLLECT-1: the commits (real git, local bare repository)', () => {
  const git = (cwd: string, ...a: string[]) =>
    execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: 'pipe' }).trim();
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid'];

  /** A store with a market/ folder, a clone where the workflow runs, and a second writer. */
  function setup({ etf = true } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-git-'));
    roots.push(root);
    fs.mkdirSync(path.join(root, 'apps/web'), { recursive: true });
    fs.symlinkSync(path.join(REPO, 'apps/web/scripts'), path.join(root, 'apps/web/scripts'));
    const bare = path.join(root, 'store.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
    const seed = path.join(root, 'seed');
    execFileSync('git', ['clone', '-q', bare, seed], { stdio: 'pipe' });
    if (etf) {
      fs.mkdirSync(path.join(seed, 'market/etf/summary/2026-12-04'), { recursive: true });
      fs.writeFileSync(path.join(seed, 'market/etf/runs.jsonl'), '{"event":"started"}\n');
      fs.writeFileSync(path.join(seed, 'market/etf/summary/2026-12-04/a.json'), '{}\n');
    }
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
      // the pinned commit is the rebased one, now main, and the clone stands on it
      const main = git(bare, 'rev-parse', 'main');
      expect(r.out).toContain(`commit=${main}\n`);
      expect(git(analytics, 'rev-parse', 'HEAD')).toBe(main);
    },
    TIMEOUT
  );

  it(
    'should check each commit of the push on its own: a line removed, then put back, is refused',
    () => {
      const { root, bare, analytics } = setup();
      const before = git(bare, 'rev-parse', 'main');
      const runs = path.join(analytics, 'market/etf/runs.jsonl');
      const seeded = fs.readFileSync(runs, 'utf8');
      // two stray local commits: the first removes the line, the second restores it, so the
      // combined change is empty and only a commit-by-commit check sees the removal
      fs.writeFileSync(runs, '');
      git(analytics, ...id, 'commit', '-q', '-am', 'remove');
      fs.writeFileSync(runs, seeded);
      git(analytics, ...id, 'commit', '-q', '-am', 'restore');
      fs.appendFileSync(runs, '{"event":"ended"}\n');
      const r = runStep(root, 'Commit the pull');
      expect(r.status).not.toBe(0);
      expect(r.log).toMatch(/runs\.jsonl: not an append/);
      expect(r.out).toBe('');
      expect(git(bare, 'rev-parse', 'main')).toBe(before);
    },
    TIMEOUT
  );

  it(
    'should allow an append after a torn last line (the newline appendJsonlLine adds first)',
    () => {
      const { root, bare, seed, analytics } = setup();
      // a run killed mid-write left a line without its newline, and that was committed
      fs.appendFileSync(path.join(seed, 'market/etf/runs.jsonl'), '{"event":"ended","at":');
      git(seed, 'add', '-A');
      git(seed, ...id, 'commit', '-q', '-m', 'torn');
      git(seed, 'push', '-q', 'origin', 'HEAD:main');
      git(analytics, 'pull', '-q', 'origin', 'main');
      fs.appendFileSync(path.join(analytics, 'market/etf/runs.jsonl'), '\n{"event":"started"}\n');
      const r = runStep(root, 'Commit the pull');
      expect(r.status, r.log).toBe(0);
      expect(r.out).toContain(`commit=${git(bare, 'rev-parse', 'main')}\n`);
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

  it(
    'should pin the current main when the store has no market/etf yet (its first run wrote nothing)',
    () => {
      const { root, bare } = setup({ etf: false });
      const r = runStep(root, 'Commit the pull', { MODE: 'fallback' });
      expect(r.status, r.log).toBe(0);
      expect(r.out).toContain(`commit=${git(bare, 'rev-parse', 'main')}\n`);
    },
    TIMEOUT
  );

  it(
    'should pin and stand on the main of the moment when another writer pushed after the clone',
    () => {
      const { root, bare, seed, analytics } = setup();
      const cloned = git(analytics, 'rev-parse', 'HEAD');
      fs.appendFileSync(path.join(seed, 'market/daily/btc.csv'), '2026-12-12,1\n');
      git(seed, 'add', '-A');
      git(seed, ...id, 'commit', '-q', '-m', 'store collection');
      git(seed, 'push', '-q', 'origin', 'HEAD:main');
      const main = git(bare, 'rev-parse', 'main');
      expect(main).not.toBe(cloned);
      const r = runStep(root, 'Commit the pull', { MODE: 'fallback' });
      expect(r.status, r.log).toBe(0);
      expect(r.out).toContain(`commit=${main}\n`);
      // the summary then reads that commit's files, not the clone's older ones
      expect(git(analytics, 'rev-parse', 'HEAD')).toBe(main);
      expect(fs.readFileSync(path.join(analytics, 'market/daily/btc.csv'), 'utf8')).toContain(
        '2026-12-12'
      );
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
      run('2026-12-15T14:00:00Z', ETF_SUMMARY_SLOTS[0], 'failure'),
      run('2026-12-16T09:00:00Z', ETF_SUMMARY_SLOTS[1]),
    ])
      expect(
        etfCollectWatch({
          runs: [run('2026-12-13T06:00:00Z', CRONS[0]), s],
          now: WEDNESDAY_NIGHT,
        }).ok
      ).toBe(true);
  });

  it('should pass with a final or fallback run created on time at its own slot this week', () => {
    // the week of WEDNESDAY_NIGHT: Sunday 2026-12-13 is day 0, so Tuesday 12-15 is day 2
    const onTime = (cron: string) => {
      const [m, h, , , d] = cron.split(' ').map(Number);
      return run(new Date(Date.UTC(2026, 11, 13 + d, h, m)).toISOString(), cron);
    };
    for (const slot of ETF_SUMMARY_SLOTS) {
      const created = onTime(slot);
      expect(Date.parse(created.createdAt), slot).toBeLessThan(WEDNESDAY_NIGHT.getTime());
      const runs = [run('2026-12-13T06:00:00Z', CRONS[0]), created];
      expect(etfCollectWatch({ runs, now: WEDNESDAY_NIGHT }).ok, slot).toBe(true);
    }
    // the fallback is scheduled before the watchdog's Wednesday-night ETF job
    const wd = yaml.load(WATCHDOG_TEXT) as { on: { schedule: { cron: string }[] } };
    const etfJob = wd.on.schedule.map((s) => s.cron).find((c) => c.endsWith(' 3')) as string;
    const minuteOfWeek = (cron: string) => {
      const [m, h, , , d] = cron.split(' ').map(Number);
      return d * 1440 + h * 60 + m;
    };
    expect(minuteOfWeek(CRONS[5])).toBeLessThan(minuteOfWeek(etfJob));
  });

  it('should fail with nothing since Saturday, or no summary run since Tuesday', () => {
    expect(etfCollectWatch({ runs: [], now: WEDNESDAY_NIGHT }).ok).toBe(false);
    // last weekend's run is not this weekend's: the watch says nothing ran since Saturday
    const lastWeekend = etfCollectWatch({
      runs: [run('2026-12-06T06:00:00Z', CRONS[0])],
      now: WEDNESDAY_NIGHT,
    });
    expect(lastWeekend.ok).toBe(false);
    expect(lastWeekend.reason).toMatch(/no ETF collection ran since 2026-12-12T00:00:00/);
    const weekendOnly = [
      run('2026-12-13T06:00:00Z', CRONS[0]),
      run('2026-12-14T20:00:00Z', CRONS[2]),
    ];
    const r = etfCollectWatch({ runs: weekendOnly, now: WEDNESDAY_NIGHT });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/no final or fallback run/);
    // true even when the refresh's own call wrote one: it says where to look, never "no summary"
    expect(r.reason).toMatch(
      /no scheduled run wrote .* see the "Weekly ETF summary" line of its PR/
    );
    expect(r.reason).not.toMatch(/this week has no summary/);
    expect(r.reason).toMatch(/nothing is dispatched/);
  });

  it('should not count a cancelled, skipped or never-started run, nor a final run before Tuesday', () => {
    const base = run('2026-12-13T06:00:00Z', CRONS[0]);
    for (const c of ['cancelled', 'skipped', 'startup_failure'])
      expect(
        etfCollectWatch({
          runs: [base, run('2026-12-15T14:00:00Z', ETF_SUMMARY_SLOTS[0], c)],
          now: WEDNESDAY_NIGHT,
        }).ok
      ).toBe(false);
    // last week's Tuesday run is before this Saturday
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-08T14:00:00Z', ETF_SUMMARY_SLOTS[0])],
        now: WEDNESDAY_NIGHT,
      }).ok
    ).toBe(false);
    // a summary-slot run created this weekend but before Tuesday is not this week's summary
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-14T20:00:00Z', ETF_SUMMARY_SLOTS[1])],
        now: WEDNESDAY_NIGHT,
      }).ok
    ).toBe(false);
    // a late pull is not a summary run: P4 (Monday) can start on Tuesday
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-15T03:00:00Z', CRONS[3])],
        now: WEDNESDAY_NIGHT,
      }).ok
    ).toBe(false);
    // only scheduled runs count: the weekly refresh's own call is listed under the refresh
    expect(
      etfCollectWatch({
        runs: [base, run('2026-12-15T14:00:00Z', ETF_SUMMARY_SLOTS[0], 'success', 'push')],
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
    // its own schedule only: run by hand before Tuesday it would fail for a week not yet due
    expect(wd.jobs['assert-etf-collection-ran'].if).toBe("github.event.schedule == '0 23 * * 3'");
    const runStep = wd.jobs['assert-etf-collection-ran'].steps.at(-1)!.run!;
    expect(runStep).toContain('--workflow market-etf-collect.yml --branch main');
    expect(runStep).toContain('collect-watch.mjs --etf');
    // the run name carries the slot the watch matches on; a call names its mode instead
    expect(WF_TEXT).toContain(
      "run-name: Market ETF collection (${{ inputs.mode && format('call {0}', inputs.mode) || github.event.schedule }})"
    );
  });
});
