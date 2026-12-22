/**
 * STORE-ENV-1 · the store's writer token is reachable only from `main` (register 5.872;
 * founder 2026-11-11, DR-2026-11-11-market-cleanup-decisions item 1; widened by plan MP-5).
 *
 * Requirement: MARKET_DATA_TOKEN is an environment secret of `market-data`, whose deployment
 * branch rule admits `main` only. The two jobs that read it, the store collection
 * (`market-data-collect.yml` `collect`) and the ETF collection (`market-etf-collect.yml`
 * `collect`, plan MP-5), declare that environment. A called workflow receives a secret only
 * when its caller passes it by name, and resolves it to an empty string otherwise (GitHub docs,
 * reusable workflows): the 2026-11-24 top-up ran with no token for that reason (register
 * 5.1030). So each callable writer declares every secret it reads `required: true`, and every
 * caller passes exactly those secrets by name and nothing more (no `inherit`); the token's
 * value is still the environment's, because the job that reads it declares the environment.
 * No other workflow reads it. The branch rule itself lives in the repository settings, outside
 * the code: it was verified through the API when it was set (2026-11-11) and is re-checked in
 * the record of every PR that touches these files.
 *
 * Reads the workflow files only. Outside the weekly-gate directories (GATE-BOUND-1).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const WORKFLOWS = join(__dirname, '../../../../../../.github/workflows');
/** A workflow's text with its comment lines removed, so a comment can neither satisfy nor trip a check. */
const read = (name: string) =>
  readFileSync(join(WORKFLOWS, name), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
const workflowFiles = () => readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f));
const COLLECT = 'market-data-collect.yml';
const ETF = 'market-etf-collect.yml';
/** Each store writer and the secrets it declares for a caller, in order. */
const WRITERS: Record<string, string[]> = {
  [COLLECT]: ['MARKET_DATA_TOKEN'],
  [ETF]: ['MARKET_DATA_TOKEN', 'CRYPTOETF_API_KEY', 'SOSOVALUE_API_KEY'],
};

/** Each job block (two-space indent) of a workflow that calls `callee`. */
function callerJobs(text: string, callee: string): string[] {
  const at = text.indexOf('\njobs:\n');
  if (at === -1) return [];
  return text
    .slice(at)
    .split(/\n(?= {2}[A-Za-z0-9_-]+:\n)/)
    .filter((job) => job.includes(`uses: ./.github/workflows/${callee}`));
}

/** A workflow's text without the `secrets:` block of its calls to the two writers. */
function outsideCalls(text: string): string {
  return Object.keys(WRITERS)
    .flatMap((callee) => callerJobs(text, callee))
    .reduce(
      (rest, job) => rest.replace(job, job.replace(/\n {4}secrets:\n(?: {6}.*\n?)+/, '\n')),
      text
    );
}

/** The secret names a `workflow_call` block declares, in order. */
function declaredSecrets(text: string): string[] {
  const call = text.slice(text.indexOf('\n  workflow_call:'), text.indexOf('\npermissions:'));
  const secrets = call.slice(call.indexOf('\n    secrets:\n'));
  const block = secrets.slice(1).split(/\n(?= {4}\S)/)[0];
  return (block.match(/\n {6}[A-Z0-9_]+:/g) ?? []).map((m) => m.trim().slice(0, -1));
}

describe('STORE-ENV-1: the store writer token is bound to the main-only environment', () => {
  for (const [file, secrets] of Object.entries(WRITERS)) {
    const text = read(file);

    it(`should declare the market-data environment on the job that reads the token (${file})`, () => {
      const job = text.slice(text.indexOf('\n  collect:\n'));
      const header = job.slice(0, job.indexOf('\n    steps:'));
      expect(header).toMatch(/\n {4}environment: market-data\n/);
      expect(job).toContain('${{ secrets.MARKET_DATA_TOKEN }}');
    });

    it(`should require exactly its secrets from a caller, each required (${file}, 5.1030)`, () => {
      expect(declaredSecrets(text)).toEqual(secrets);
      for (const name of secrets)
        expect(text).toMatch(new RegExp(`\\n {6}${name}:\\n {8}required: true\\n`));
    });
  }

  it('should have every caller pass exactly the secrets its callee declares, by name (5.1030)', () => {
    const callers = workflowFiles().flatMap((f) =>
      Object.keys(WRITERS).flatMap((callee) =>
        callerJobs(read(f), callee).map((job) => ({ f, callee, job }))
      )
    );
    // the weekly refresh calls both: its top-up, and the week's ETF summary (plan MP-12 A2)
    expect(callers.map(({ f, callee }) => `${f} -> ${callee}`)).toEqual([
      `market-refresh-weekly.yml -> ${COLLECT}`,
      `market-refresh-weekly.yml -> ${ETF}`,
    ]);
    for (const { job, callee } of callers) {
      expect(job).not.toMatch(/secrets:\s*inherit/);
      expect(job.match(/\$\{\{ secrets\.[A-Z0-9_]+ \}\}/g)).toEqual(
        WRITERS[callee].map((n) => `\${{ secrets.${n} }}`)
      );
      // the whole `secrets:` block, in order, under the job (not under `with:`)
      const block = WRITERS[callee]
        .map((n) => ` {6}${n}: \\$\\{\\{ secrets\\.${n} \\}\\}\\n`)
        .join('');
      expect(job).toMatch(new RegExp(`\\n {4}secrets:\\n${block}`));
    }
  });

  it('should name the token in no other workflow, and in the caller only inside the call', () => {
    const named = workflowFiles().filter((f) => /secrets\.MARKET_DATA_TOKEN\b/.test(read(f)));
    expect(named.sort()).toEqual([COLLECT, ETF, 'market-refresh-weekly.yml'].sort());
    const weekly = read('market-refresh-weekly.yml');
    expect(outsideCalls(weekly)).not.toMatch(/secrets\.MARKET_DATA_TOKEN\b/);
  });

  it('should name the ETF provider keys in the ETF collection, and in the caller only inside the call', () => {
    const named = workflowFiles().filter((f) =>
      /secrets\.(CRYPTOETF|SOSOVALUE)_API_KEY\b/.test(read(f))
    );
    expect(named.sort()).toEqual([ETF, 'market-refresh-weekly.yml'].sort());
    expect(outsideCalls(read('market-refresh-weekly.yml'))).not.toMatch(
      /(CRYPTOETF|SOSOVALUE)_API_KEY/
    );
  });

  it('should read every secret by its plain name, so the checks above can see it', () => {
    for (const f of workflowFiles()) {
      expect(read(f), f).not.toMatch(/toJSON\(\s*secrets|secrets\s*\[/i);
      const names = [...read(f).matchAll(/\bsecrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
      expect(
        names.filter((n) => n !== n.toUpperCase()),
        f
      ).toEqual([]);
    }
  });
});
