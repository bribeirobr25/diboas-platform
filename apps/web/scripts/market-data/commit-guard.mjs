#!/usr/bin/env node
/**
 * commit-guard.mjs — refuse a staged change in the analytics checkout that is
 * not an append-only change under `market/` (market data store).
 *
 * The analytics repository is on a plan without branch protection (the API
 * answers 403), so nothing on the server stops a rewrite: this guard, run by
 * the workflow just before its commit, is the enforcement. It reads the index,
 * never the working tree.
 *
 * Allowed:
 *   - A (added) anywhere under `market/` except `checks/accepted-exceptions.json` and
 *     `checks/reviews/` (only a person changes those, through a reviewed PR; 5.776);
 *   - M (modified) on files that only ever grow: `daily/*.csv`,
 *     `events/*.distributions.csv`, `raw/manifest.jsonl`, `revisions.jsonl`,
 *     with ZERO deleted lines; the daily file of a `revisable` catalogue series
 *     (US M2 and Eurostat's HICP over their whole history; the ECB's four MIR
 *     rates only inside their `revisionWindowMonths`, 5.1118) may also change
 *     lines, never removing more than it adds (the publisher revises; the
 *     collector logs each change in revisions.jsonl);
 *   - M on `derived/**` (rebuilt in full from the stored days every run).
 *   - the ETF collection's growing files (MP-5): `etf/ledger/<YYYY-MM>.jsonl`,
 *     `etf/raw/manifest.jsonl` and `etf/runs.jsonl`, when the old file is a byte prefix of
 *     the new one (an append after a torn last line is one).
 *     Everything else under `etf/` (response bodies, weekly summaries) may only
 *     be added: a summary is never changed once written.
 * Refused: anything outside `market/`, any deletion, rename, copy or type
 * change, any other modification.
 *
 * SCOPES (MP-5): two collections write the same store and never the same files.
 * `--only market/etf/` (the ETF collection) refuses anything outside that
 * prefix; `--except market/etf/` (the store collection and its top-up) refuses
 * anything under it.
 *
 *   node commit-guard.mjs [--only P | --except P]              (the index)
 *   node commit-guard.mjs [--only P | --except P] --range A..B (each commit in the range)
 *   exit 1 = refused, 2 = bad arguments
 *
 * A range is checked COMMIT BY COMMIT (MP-5): the combined change of two commits
 * can hide one that removed lines and one that put them back.
 */

import { execFileSync } from 'node:child_process';
import { isDirectInvocation } from '../market-refresh/lib/invocation.mjs';
import { SERIES } from './catalogue.mjs';
import { readCsvText, withinRevisionWindow } from './store.mjs';

const GROWS = [
  /^market\/daily\/[a-z0-9_]+\.csv$/,
  /^market\/events\/[a-z0-9_]+\.distributions\.csv$/,
  /^market\/raw\/manifest\.jsonl$/,
  /^market\/revisions\.jsonl$/,
];
// The ETF collection's growing files (MP-5): the ledger split by month of retrieval, the
// evidence manifest and the run log. Checked BYTE BY BYTE: the old file must be a prefix of the
// new one, so a row inserted mid-file is refused (counting lines cannot see that), and the
// newline `appendJsonlLine` writes after a torn last line is an append (counting lines read it
// as a removed line and refused every later commit; audits 2 and 3, 2026-12-03).
const ETF_GROWS = [
  /^market\/etf\/ledger\/\d{4}-\d{2}\.jsonl$/,
  /^market\/etf\/raw\/manifest\.jsonl$/,
  /^market\/etf\/runs\.jsonl$/,
];

/**
 * True when `after` only adds bytes to `before`: `before` is its prefix. A torn last line (no
 * newline) followed by `appendJsonlLine`'s newline and a whole row is such an append.
 *
 * @param {Buffer} before
 * @param {Buffer} after
 */
export function onlyAppends(before, after) {
  return after.length >= before.length && after.subarray(0, before.length).equals(before);
}
// The series whose publisher revises past values (M2, Eurostat's HICP, the ECB's
// MIR rates): the catalogue is the one list; the collector logs each change in
// revisions.jsonl.
const REVISABLE = SERIES.filter((s) => s.revisable).map(
  (s) => new RegExp(`^market/daily/${s.id}\\.csv$`)
);
/** The daily file of each series with a revision window, and its window in months. */
export const WINDOWED = new Map(
  SERIES.filter((s) => s.revisable && s.revisionWindowMonths != null).map((s) => [
    `market/daily/${s.id}.csv`,
    s.revisionWindowMonths,
  ])
);

/**
 * The reasons a windowed daily file's change is refused: a stored date removed,
 * or a stored date's line changed outside the window counted back from the
 * newest date stored before the change (the guard is the trust boundary,
 * ADR-002; the collector applies the same window).
 *
 * @param {string} path
 * @param {{before: string, after: string}} contents the file at HEAD and in the index
 * @param {number} months
 */
export function windowViolations(path, { before, after }, months) {
  let old;
  let rows;
  try {
    old = readCsvText(before, `${path} (before)`);
    rows = readCsvText(after, `${path} (after)`);
  } catch (e) {
    return [`${path}: ${e.message}`];
  }
  const out = [];
  // one line per date: a second line for a stored date would let a change pass unseen
  const now = new Map();
  for (const r of rows) {
    if (now.has(r.date)) out.push(`${path}: ${r.date} appears more than once`);
    now.set(r.date, JSON.stringify(r));
  }
  // the window is counted from the newest date stored BEFORE the change, as the collector does
  const newest = old.at(-1)?.date ?? null;
  for (const r of old) {
    const line = now.get(r.date);
    if (line == null) out.push(`${path}: ${r.date} removed`);
    else if (line !== JSON.stringify(r) && !withinRevisionWindow(newest, r.date, months))
      out.push(`${path}: ${r.date} changed outside its ${months}-month revision window`);
  }
  return out;
}

/**
 * The before and after text of every modified windowed file, read through `blob`
 * (`git show <spec>`), for `evaluateStaged`'s window re-check.
 *
 * @param {{status: string, path: string}[]} changes
 * @param {(spec: string) => Buffer | string} blob
 * @param {string} before the "before" tree prefix, e.g. `HEAD:` or `<commit>^:`
 * @param {string} after the "after" tree prefix, e.g. `:` (the index) or `<commit>:`
 */
export function windowContents(changes, blob, before, after) {
  return new Map(
    changes
      .filter((c) => c.status[0] === 'M' && WINDOWED.has(c.path))
      .map((c) => [
        c.path,
        { before: String(blob(before + c.path)), after: String(blob(after + c.path)) },
      ])
  );
}
const REBUILT = /^market\/derived\//;
// Changed only through a reviewed pull request, never by a collection: the exceptions
// file and the reviewed records (the range-pass report and its reviews, 5.776).
const HUMAN_ONLY = /^market\/checks\/(?:accepted-exceptions\.json|reviews\/)/;

/** The one prefix a scope may name: a folder under `market/`, ending in `/`. */
export const SCOPE_PREFIX = /^market\/[a-z0-9_-]+\/$/;

/**
 * @param {{status:string, path:string}[]} changes from `git diff --cached --name-status`
 * @param {Map<string, {added:number, deleted:number}>} numstat by path
 * @param {{only?: string, except?: string}} [scope] — a prefix this writer must stay inside
 *   (`only`) or must never touch (`except`)
 * @param {Map<string, boolean>} [appends] — for the ETF growing files, whether the change only
 *   appends bytes (`onlyAppends`); a path missing here is refused
 * @param {Map<string, {before: string, after: string}>} [contents] — for the windowed revisable
 *   daily files, the file before and after; a path missing here is refused
 * @returns {string[]} reasons the commit is refused (empty = allowed)
 */
export function evaluateStaged(
  changes,
  numstat,
  scope = {},
  appends = new Map(),
  contents = new Map()
) {
  const refused = [];
  for (const { status, path } of changes) {
    const kind = status[0];
    if (scope.only && !path.startsWith(scope.only))
      refused.push(`${path}: outside ${scope.only}, which is all this collection writes`);
    else if (scope.except && path.startsWith(scope.except))
      refused.push(`${path}: under ${scope.except}, which another collection writes`);
    else if (!path.startsWith('market/')) refused.push(`${path}: outside market/`);
    else if (HUMAN_ONLY.test(path))
      refused.push(`${path}: only a reviewed PR changes the exceptions or the review records`);
    else if (kind === 'A') continue;
    else if (kind === 'M') {
      if (REBUILT.test(path)) continue;
      const counts = numstat.get(path);
      const readable =
        counts != null && Number.isFinite(counts.added) && Number.isFinite(counts.deleted);
      if (REVISABLE.some((r) => r.test(path))) {
        if (!readable) refused.push(`${path}: unreadable line counts (a binary or missing diff)`);
        else if (counts.deleted > counts.added)
          refused.push(
            `${path}: more lines removed than added in a revisable file (a revision replaces a line)`
          );
        else if (WINDOWED.has(path)) {
          const c = contents.get(path);
          if (!c) refused.push(`${path}: revision window not checked (no file contents given)`);
          else refused.push(...windowViolations(path, c, WINDOWED.get(path)));
        }
        continue;
      }
      if (ETF_GROWS.some((r) => r.test(path))) {
        if (appends.get(path) !== true)
          refused.push(`${path}: not an append to an append-only file`);
        continue;
      }
      if (!GROWS.some((r) => r.test(path)))
        refused.push(`${path}: modified, and it is not an append-only file`);
      else if (counts != null && !readable)
        refused.push(`${path}: unreadable line counts (a binary or missing diff)`);
      else if ((counts?.deleted ?? 1) > 0)
        refused.push(`${path}: lines removed from an append-only file`);
    } else
      refused.push(
        `${path}: ${status} (deletions, renames, copies and type changes are never allowed)`
      );
  }
  return refused;
}

/** Parse `git diff --cached --name-status -z` output. */
export function parseNameStatus(z) {
  const parts = z.split('\0').filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length;) {
    const status = parts[i++];
    if (/^[RC]/.test(status)) {
      out.push({ status, path: parts[i + 1] ?? '' }, { status, path: parts[i] ?? '' });
      i += 2;
    } else out.push({ status, path: parts[i++] ?? '' });
  }
  return out;
}

/** Parse `git diff --cached --numstat -z` output (renames excluded by --no-renames upstream). */
export function parseNumstat(z) {
  const m = new Map();
  for (const rec of z.split('\0').filter(Boolean)) {
    const [added, deleted, ...rest] = rec.split('\t');
    // git writes `-` for a binary file: NaN, which the guard refuses as unreadable
    m.set(rest.join('\t'), {
      added: added === '-' ? NaN : Number(added),
      deleted: deleted === '-' ? NaN : Number(deleted),
    });
  }
  return m;
}

/**
 * Read the command line. Returns the scope and the range, or an error.
 *
 * @param {string[]} argv
 * @returns {{scope: {only?: string, except?: string}, range: string | null} | {error: string}}
 */
export function parseArgs(argv) {
  const scope = {};
  let range = null;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === '--range') {
      if (!/^[\w./-]+\.\.[\w./-]+$/.test(value ?? '')) return { error: '--range must be A..B' };
      range = value;
    } else if (flag === '--only' || flag === '--except') {
      if (!SCOPE_PREFIX.test(value ?? '')) return { error: `${flag} must name a market/ folder` };
      scope[flag.slice(2)] = value;
    } else return { error: `unknown argument ${flag}` };
    i += 1;
  }
  if (scope.only && scope.except) return { error: 'use --only or --except, not both' };
  return { scope, range };
}

if (isDirectInvocation(import.meta.url)) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const args = parseArgs(process.argv.slice(2));
  if ('error' in args) {
    console.error(args.error);
    process.exit(2);
  }
  // Default: the index. `--range A..B`: each commit of the range on its own (after a rebase,
  // the rebased data commits are re-checked against the branch they now sit on).
  const targets = args.range
    ? git('rev-list', '--reverse', args.range)
        .split('\n')
        .filter(Boolean)
        .map((c) => [`${c}^`, c])
    : [['--cached']];
  const blob = (spec) => execFileSync('git', ['show', spec], { maxBuffer: 256 * 1024 * 1024 });
  const refused = [];
  let paths = 0;
  for (const what of targets) {
    const changes = parseNameStatus(git('diff', ...what, '--name-status', '--no-renames', '-z'));
    const numstat = parseNumstat(git('diff', ...what, '--numstat', '--no-renames', '-z'));
    // the index against HEAD, or a range commit against its parent
    const [before, after] =
      what[0] === '--cached' ? ['HEAD:', ':'] : [`${what[0]}:`, `${what[1]}:`];
    const appends = new Map(
      changes
        .filter((c) => c.status[0] === 'M' && ETF_GROWS.some((r) => r.test(c.path)))
        .map((c) => [c.path, onlyAppends(blob(before + c.path), blob(after + c.path))])
    );
    const contents = windowContents(changes, (spec) => blob(spec).toString('utf8'), before, after);
    paths += changes.length;
    refused.push(...evaluateStaged(changes, numstat, args.scope, appends, contents));
  }
  if (refused.length) {
    console.error(`REFUSED (${refused.length}):\n  ${refused.slice(0, 40).join('\n  ')}`);
    process.exit(1);
  }
  const where = args.scope.only ?? 'market/';
  console.log(
    `commit guard: ${paths} path(s) in ${args.range ? `${targets.length} commit(s)` : 'the index'}, all append-only under ${where}`
  );
}
