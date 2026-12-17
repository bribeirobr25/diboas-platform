/**
 * The refresh watchdog's rule (PENDING_ALL 5.151; plan 5.1122 §10.1, the refresh at Tuesday
 * 02:07 UTC). Requirement: the watchdog passes when a weekly refresh run, not a rehearsal and
 * not one that ended without starting, was created since this cycle's start (Tuesday 00:00 UTC),
 * wherever in the week GitHub starts the watchdog itself; it fails, with the remedy, when none
 * was. Fixtures only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { refreshWatchVerdict } from '../../../../scripts/market-refresh/refresh-watch.mjs';

type Run = {
  createdAt: string;
  displayTitle?: string;
  status?: string;
  conclusion?: string | null;
};
const weekly = (createdAt: string, conclusion: string | null = 'success'): Run => ({
  createdAt,
  displayTitle: 'Market Refresh (weekly)',
  status: conclusion === null ? 'in_progress' : 'completed',
  conclusion,
});
const verdict = (runs: Run[], now: string) => refreshWatchVerdict({ runs, now: new Date(now) });

// the on-time refresh of the cycle starting Tuesday 2026-12-22, and last week's
const ON_TIME = weekly('2026-12-22T02:07:00Z');
const LAST_WEEK = weekly('2026-12-16T02:25:31Z');

describe('the refresh watchdog: a weekly run was created this cycle', () => {
  it('should pass for an on-time 02:07 refresh at every watchdog start through the week', () => {
    // its own slot, the latest start measured so far plus a day, and a start on Thursday
    for (const now of ['2026-12-22T22:00:00Z', '2026-12-23T17:05:00Z', '2026-12-24T07:00:00Z']) {
      const v = verdict([ON_TIME, LAST_WEEK], now);
      expect(v.ok, now).toBe(true);
      expect(v.reason).toMatch(/created 2026-12-22T02:07:00Z/);
    }
  });

  it('should pass for a run still in progress, and one that failed a data gate', () => {
    expect(verdict([weekly('2026-12-22T14:00:00Z', null)], '2026-12-22T22:00:00Z').ok).toBe(true);
    expect(verdict([weekly('2026-12-22T14:00:00Z', 'failure')], '2026-12-22T22:00:00Z').ok).toBe(
      true
    );
  });

  it('should count a run created at exactly Tuesday 00:00, and not one a second before', () => {
    expect(verdict([weekly('2026-12-22T00:00:00Z')], '2026-12-22T22:00:00Z').ok).toBe(true);
    const v = verdict([weekly('2026-12-21T23:59:59Z'), LAST_WEEK], '2026-12-22T22:00:00Z');
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/since 2026-12-22T00:00:00\.000Z/);
  });

  it('should fail with the remedy when only last week ran (Tuesday and Wednesday dropped)', () => {
    const v = verdict([LAST_WEEK], '2026-12-23T17:05:00Z');
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/gh workflow run market-refresh-weekly\.yml --ref main/);
    expect(verdict([], '2026-12-22T22:00:00Z').ok).toBe(false);
  });

  it('should not count a rehearsal, which opens no PR', () => {
    const rehearsal = {
      ...weekly('2026-12-22T09:00:00Z'),
      displayTitle: 'Market Refresh REHEARSAL (no PR)',
    };
    expect(verdict([rehearsal, LAST_WEEK], '2026-12-22T22:00:00Z').ok).toBe(false);
  });

  it('should not count a run that was cancelled or failed to start', () => {
    for (const c of ['cancelled', 'startup_failure']) {
      expect(
        verdict([weekly('2026-12-22T09:00:00Z', c), LAST_WEEK], '2026-12-22T22:00:00Z').ok,
        c
      ).toBe(false);
    }
  });

  it('should pass for a Wednesday run that skipped (it ends success: the run was created)', () => {
    // a Tuesday dropped, the Wednesday retry ran and decided; the watchdog asks only "created"
    expect(verdict([weekly('2026-12-23T02:40:00Z'), LAST_WEEK], '2026-12-23T17:05:00Z').ok).toBe(
      true
    );
  });
});

describe('the refresh watchdog is wired to this rule', () => {
  const repo = path.resolve(__dirname, '../../../../../..');
  const wd = fs.readFileSync(
    path.join(repo, '.github/workflows/market-refresh-watchdog.yml'),
    'utf8'
  );
  const script = fs.readFileSync(
    path.join(repo, 'apps/web/scripts/market-refresh/refresh-watch.mjs'),
    'utf8'
  );

  it('should run refresh-watch.mjs on the listing, with no age rule of its own', () => {
    expect(wd).toMatch(
      /RUNS_FILE="\$RUNNER_TEMP\/refresh-runs\.json" node apps\/web\/scripts\/market-refresh\/refresh-watch\.mjs/
    );
    expect(wd).toMatch(/--workflow market-refresh-weekly\.yml/);
    expect(wd).toMatch(/--json createdAt,displayTitle,status,conclusion/);
    // the workflow's own lines (its header still names the superseded rule, as history)
    const code = wd
      .split('\n')
      .filter((l) => !/^\s*#/.test(l))
      .join('\n');
    expect(code).not.toMatch(/MAX_AGE_HOURS|age_hours|date -u -d/);
  });

  it('should take the cycle start and the rehearsal test from retry-decision.mjs, never a copy', () => {
    expect(script).toMatch(
      /import \{ cycleStartUtc, isRehearsal \} from '\.\/retry-decision\.mjs';/
    );
    expect(script).not.toMatch(/function cycleStartUtc|const cycleStartUtc|REHEARSAL\\b/);
  });
});
