/**
 * ETF-STEP-1 · the weekly refresh asks for the week's ETF summary first (plan MP-12 A2).
 *
 * Requirements:
 *  - the `etf` job calls the ETF collection in `fallback` mode (the summary only, no download),
 *    only on the schedule from main (decision A-5), and its own variable switches it off;
 *  - the refresh waits for it and runs whatever it concludes; a failed call never marks the
 *    weekly run failed, while a scheduled collection still fails visibly;
 *  - the refresh PR says what the call did, from its report and never from the job's colour.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// js-yaml ships no types: required as in geniusControlsGrow.test.ts
const yaml = require('js-yaml') as { load: (text: string) => unknown };

type Job = {
  needs?: string | string[];
  if?: string;
  uses?: string;
  with?: Record<string, unknown>;
  secrets?: Record<string, string> | string;
  permissions?: Record<string, string>;
  'continue-on-error'?: string | boolean;
  steps?: { name?: string; run?: string; env?: Record<string, string> }[];
};
const workflow = (name: string) =>
  yaml.load(
    fs.readFileSync(
      path.join(path.resolve(__dirname, '../../../../../..'), '.github/workflows', name),
      'utf8'
    )
  ) as { jobs: Record<string, Job> };
const WEEKLY = workflow('market-refresh-weekly.yml').jobs;
const COLLECT = workflow('market-etf-collect.yml').jobs.collect;

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

describe('ETF-STEP-1: the call', () => {
  it('should ask for the summary only, on the schedule from main, with a switch of its own', () => {
    const { etf } = WEEKLY;
    expect(etf.uses).toBe('./.github/workflows/market-etf-collect.yml');
    expect(etf.with).toEqual({ mode: 'fallback' });
    expect(etf.needs).toBe('decide');
    // the whole condition: a dropped or added clause fails
    expect(etf.if?.trim()).toBe(
      "needs.decide.outputs.run == 'true' && github.event_name == 'schedule' && github.ref == 'refs/heads/main' && vars.MARKET_ETF_CALL != 'off'"
    );
    expect(etf.permissions).toEqual({ contents: 'read' });
    expect(etf.secrets).toEqual(
      Object.fromEntries(
        ['MARKET_DATA_TOKEN', 'CRYPTOETF_API_KEY', 'SOSOVALUE_API_KEY'].map((n) => [
          n,
          `\${{ secrets.${n} }}`,
        ])
      )
    );
  });

  it('should be waited for by the refresh, and never stop it', () => {
    expect(WEEKLY.refresh.needs).toEqual(['decide', 'topup', 'etf']);
    expect(WEEKLY.refresh.if).toBe("${{ !cancelled() && needs.decide.outputs.run == 'true' }}");
    // true for a call only: a scheduled run has no input, and its failure stays visible
    expect(COLLECT['continue-on-error']).toBe("${{ inputs.mode != '' }}");
  });
});

describe('ETF-STEP-1: the refresh PR says what the call did', () => {
  const compose = WEEKLY.refresh.steps!.find((s) => s.name === 'Compose PR body')!;
  const script = compose.run!;
  const start = script.indexOf('if [ -n "${ETF_CALL_RESULT:-}" ]; then');
  const block = script.slice(start, script.indexOf('\nfi\n', start) + 4);
  const body = (env: Record<string, string>) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etf-call-body-'));
    roots.push(dir);
    const file = path.join(dir, 'body.md');
    fs.writeFileSync(file, '');
    const r = spawnSync('bash', ['-euo', 'pipefail', '-c', block], {
      encoding: 'utf8',
      env: { NODE_ENV: 'test', PATH: process.env.PATH, BODY: file, ...env } as NodeJS.ProcessEnv,
    });
    expect(r.status, r.stderr).toBe(0);
    return fs.readFileSync(file, 'utf8');
  };
  const SUMMARY = 'market/etf/summary/2026-12-25/2026-12-29T02-10-00.000Z.json';

  it("should read the call's result, status and summary", () => {
    expect(start).toBeGreaterThan(-1);
    expect(compose.env).toMatchObject({
      ETF_CALL_RESULT: '${{ needs.etf.result }}',
      ETF_CALL_STATUS: '${{ needs.etf.outputs.status }}',
      ETF_CALL_SUMMARY: '${{ needs.etf.outputs.summary_path }}',
      ETF_CALL_HEALTH: '${{ needs.etf.outputs.health }}',
    });
    // nothing else uses the call: the refresh reads the store's current main, never a pinned commit
    const others = WEEKLY.refresh.steps!.filter((s) => s !== compose);
    expect(JSON.stringify(others)).not.toContain('needs.etf');
  });

  it('should tell the four outcomes apart, whatever colour the job had', () => {
    for (const ETF_CALL_RESULT of ['success', 'failure']) {
      expect(
        body({
          ETF_CALL_RESULT,
          ETF_CALL_STATUS: 'complete',
          ETF_CALL_SUMMARY: SUMMARY,
          ETF_CALL_HEALTH: 'success',
        })
      ).toBe(
        "\n## Weekly ETF summary\n\nThe refresh asked for the week's ETF summary, and a new one was written.\n"
      );
      expect(body({ ETF_CALL_RESULT, ETF_CALL_STATUS: 'complete', ETF_CALL_SUMMARY: '' })).toMatch(
        /the one already in the store stands\./
      );
      // whole sentence: a fail-open job can end "success", which must not be printed beside "failed"
      expect(body({ ETF_CALL_RESULT, ETF_CALL_STATUS: 'failed', ETF_CALL_SUMMARY: '' })).toContain(
        "\n\nThe request for the week's ETF summary did not finish (failed). No new summary is confirmed. See the etf job's log.\n"
      );
    }
    const skipped = body({ ETF_CALL_RESULT: 'skipped' });
    expect(skipped).toMatch(/did not ask for a new ETF summary .*MARKET_ETF_CALL is off/);
  });

  it('should call a run that ended without a report failed, never silent', () => {
    expect(body({ ETF_CALL_RESULT: 'failure' })).toMatch(/did not finish \(no report\)/);
    expect(body({ ETF_CALL_RESULT: 'cancelled', ETF_CALL_STATUS: '' })).toMatch(
      /did not finish \(no report\)/
    );
  });

  it('should not let the fail-open call hide a week with too few pulls', () => {
    const wrote = {
      ETF_CALL_RESULT: 'success',
      ETF_CALL_STATUS: 'complete',
      ETF_CALL_SUMMARY: SUMMARY,
    };
    // a check that failed, was cancelled or never ran is told; only a passed one is silent
    for (const ETF_CALL_HEALTH of ['failure', 'cancelled', 'skipped', ''])
      expect(body({ ...wrote, ETF_CALL_HEALTH }), ETF_CALL_HEALTH).toMatch(
        /a new one was written\. \*\*Check the collection:\*\* too few pulls/
      );
    expect(body({ ...wrote, ETF_CALL_HEALTH: 'success' })).not.toMatch(/Check the collection/);
    // no new summary, nothing to check
    expect(body({ ...wrote, ETF_CALL_SUMMARY: '', ETF_CALL_HEALTH: 'skipped' })).not.toMatch(
      /Check the collection/
    );
  });
});
