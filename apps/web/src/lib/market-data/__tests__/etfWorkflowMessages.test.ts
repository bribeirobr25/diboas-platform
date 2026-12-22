/**
 * What the weekly refresh PR says about ETF-01 (plan MP-12), executed: the workflow's own `run:`
 * scripts under GitHub's shell flags (`bash --noprofile --norc -eo pipefail`). The copy step is
 * fail-open for the run, the core refresh is not. Nothing under apps/web/data is read or written.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const REPO = path.join(__dirname, '../../../../../..');
const WORKFLOW = fs.readFileSync(
  path.join(REPO, '.github/workflows/market-refresh-weekly.yml'),
  'utf8'
);
const COPY = "Copy this week's ETF summary from the store";
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

/** A named step's whole YAML block, from its `- name:` to the next step. */
function stepBlock(name: string): string {
  const start = WORKFLOW.indexOf(`- name: ${name}`);
  expect(start, `step "${name}" not found`).toBeGreaterThan(-1);
  const rest = WORKFLOW.slice(start);
  const next = rest.slice(1).search(/\n {6}- (name|uses):/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

/** The `run: |` block of a named step, dedented. */
function runScript(name: string): string {
  const start = WORKFLOW.indexOf(`- name: ${name}`);
  expect(start, `step "${name}" not found`).toBeGreaterThan(-1);
  const rest = WORKFLOW.slice(start);
  const next = rest.slice(1).search(/\n {6}- (name|uses):/);
  const step = next === -1 ? rest : rest.slice(0, next + 1);
  const lines = step.split('\n');
  // A one-line `run: <command>` (the core step) as well as a `run: |` block.
  const inline = lines.map((l) => /^\s*run: (?!\|)(.+)$/.exec(l)).find(Boolean);
  if (inline) return inline[1];
  const at = lines.findIndex((l) => /^\s*run: \|\s*$/.test(l));
  expect(at, `step "${name}" has no run block`).toBeGreaterThan(-1);
  const indent = lines[at].search(/\S/) + 2;
  return lines
    .slice(at + 1)
    .filter((l) => l.trim() === '' || l.search(/\S/) >= indent)
    .map((l) => l.slice(indent))
    .join('\n');
}

/**
 * `${{ steps.etf.outputs.<k> }}` → value; `${{ steps.etf.outcome }}` → the
 * step's outcome (`__outcome`); any expression named in `extra` → its value;
 * `${{ env.X }}`/others → ''.
 */
function expand(
  script: string,
  outputs: Record<string, string>,
  extra: Record<string, string> = {}
): string {
  return script.replace(/\$\{\{\s*([^}]+?)\s*\}\}/g, (_, expr: string) => {
    if (expr in extra) return extra[expr];
    const m = /^steps\.etf\.outputs\.(\w+)$/.exec(expr);
    if (m) return outputs[m[1]] ?? '';
    if (expr === 'steps.etf.outcome') return outputs.__outcome ?? '';
    if (expr === 'steps.memo.outputs.status') return 'ok';
    return '';
  });
}

function bash(script: string, cwd: string, env: Record<string, string>) {
  return spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
    cwd,
    encoding: 'utf8',
    // A clean environment: nothing from the developer's shell leaks in.
    env: {
      NODE_ENV: 'test',
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
      ...env,
    } as NodeJS.ProcessEnv,
    timeout: 30_000,
  });
}

/** The step's `env:` mapping, resolved from the ETF outputs (as GitHub does). */
function stepEnv(
  name: string,
  outputs: Record<string, string>,
  extra: Record<string, string> = {}
): Record<string, string> {
  const start = WORKFLOW.indexOf(`- name: ${name}`);
  const step = WORKFLOW.slice(start, WORKFLOW.indexOf('run: |', start));
  const env: Record<string, string> = {};
  const block = /\n {8}env:\n((?: {10}[^\n]*\n)+)/.exec(step);
  for (const line of block?.[1].split('\n') ?? []) {
    const m = /^ {10}([A-Z_]+): (.+)$/.exec(line);
    if (m) env[m[1]] = expand(m[2], outputs, extra);
  }
  return env;
}

/** The PR-body step alone, for states the ETF step itself cannot produce here. */
function composeOnly(
  outputs: Record<string, string>,
  extra: Record<string, string> = {},
  note?: string
) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'etf-body-')));
  dirs.push(root);
  const runnerTemp = path.join(root, 'runner-temp');
  fs.mkdirSync(runnerTemp);
  if (note !== undefined) fs.writeFileSync(path.join(runnerTemp, 'carry-note.md'), note);
  const r = bash(expand(runScript('Compose PR body'), outputs, extra), root, {
    RUNNER_TEMP: runnerTemp,
    ...stepEnv('Compose PR body', outputs, extra),
  });
  expect(r.status, r.stderr).toBe(0);
  return fs.readFileSync(path.join(runnerTemp, 'pr-body.md'), 'utf8');
}

describe('the weekly PR about ETF-01, executed', () => {
  it('should state the reading in one line when no review is asked', () => {
    const body = composeOnly({
      hold: 'false',
      note: 'ETF-01: ACTIVE, 3 of the last 4 full weeks.',
    });
    expect(body).toContain('- ETF-01: ACTIVE, 3 of the last 4 full weeks.');
    expect(body).not.toContain('needs a review');
  });

  it('should open its own section when the summary asks for a review', () => {
    const body = composeOnly({ hold: 'true', note: 'ETF-01: no reading. The summary asks.' });
    expect(body).toMatch(/## ⚠️ ETF-01 needs a review before this merges\n\nETF-01: no reading/);
  });

  it('should point at the log, never invent a reading, when the step said nothing', () => {
    expect(composeOnly({})).toContain('- ETF-01: see the run log');
  });

  it('should warn and go on when the summary is refused', () => {
    const script = runScript(COPY);
    expect(script).toContain('publish-etf-weekly.mjs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-copy-'));
    const out = path.join(dir, 'output');
    const r = bash(script.replace(/node [^|]*\|\|/, '(exit 1) ||'), dir, { GITHUB_OUTPUT: out });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^::warning::the newest ETF summary was refused/);
    expect(fs.readFileSync(out, 'utf8')).toBe('refused=true\n');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a failure of the core refresh step blocking the workflow', () => {
    // The ETF copy is fail-open; the core step must not be. Executed: its own
    // script with the pipeline command failing, under GitHub's shell flags.
    // Neither the step (whole block, any key order) nor the job may turn its
    // failure into a pass.
    expect(stepBlock('Refresh pipeline (fetch → gate → compute → archive)')).not.toMatch(
      /continue-on-error/
    );
    // C1d (2026-10-21): a read-only `decide` job precedes `refresh`; neither
    // job may turn a failure into a pass.
    const jobs = WORKFLOW.slice(WORKFLOW.indexOf('\njobs:'));
    const refreshAt = jobs.indexOf('\n  refresh:\n');
    expect(refreshAt).toBeGreaterThan(-1);
    const refreshHeader = jobs.slice(refreshAt, jobs.indexOf('\n    steps:', refreshAt));
    expect(refreshHeader).not.toMatch(/continue-on-error/);
    expect(jobs.slice(0, refreshAt)).not.toMatch(/continue-on-error/);
    const script = runScript('Refresh pipeline (fetch → gate → compute → archive)');
    expect(script).toContain('node apps/web/scripts/market-refresh/run.mjs --append-btc');
    expect(script).not.toMatch(/\|\| *true|\|\| *:|set \+e/);
    const r = bash(
      script.replace('node apps/web/scripts/market-refresh/run.mjs --append-btc', '(exit 1)'),
      os.tmpdir(),
      {}
    );
    expect(r.status).not.toBe(0);
  });

  it('includes the carry note only for a carry', () => {
    const note = '## This PR carries an unmerged week (PR #751)';
    expect(
      composeOnly(
        { __outcome: 'success', status: 'ok' },
        { 'steps.carry.outputs.decision': 'carry' },
        note
      )
    ).toContain(note);
    expect(
      composeOnly(
        { __outcome: 'success', status: 'ok' },
        { 'steps.carry.outputs.decision': 'refuse' },
        note
      )
    ).not.toContain(note);
  });
});
