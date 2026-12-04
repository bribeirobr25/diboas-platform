/**
 * sim-lock.mjs — the next-week simulator's lock and recovery (register 5.1094, plan v2 §2.6).
 *
 * The simulator changes committed market data in place and puts it back in a `finally`. A run
 * killed outright (`kill -9`, a signal to the parent alone, a closed terminal, a tool timeout)
 * never reaches that `finally`, and the data stays changed. The lock makes that visible and
 * undoable:
 *   * it is created exclusively before any change, and holds the pid, the HEAD sha, the start
 *     time and a manifest (repo-relative path + sha256) of every file the run may change;
 *   * it holds no file contents: the simulator only starts on a clean tree, so HEAD is the copy;
 *   * a lock whose pid is still a simulator means another run is in progress (refuse); any other
 *     lock means an interrupted run, undone only on an explicit `--recover`, so an edit made on
 *     purpose after a crash is never overwritten on its own.
 *
 * Every function takes its paths as arguments (no default location), so tests run only in
 * temporary folders and can never touch a live run's lock.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/**
 * @param {string[]} files  absolute paths the run may change
 * @param {string} repoRoot
 * @returns {{ path: string, sha256: string }[]}  repo-relative, sorted
 */
export function manifestOf(files, repoRoot) {
  return files
    .map((abs) => ({ path: path.relative(repoRoot, abs), sha256: sha256(fs.readFileSync(abs)) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * Create the lock exclusively and whole: the content is written to a temporary file first, then
 * hard-linked to the lock's name (atomic, and refused when the name exists).
 * @returns {boolean} false when a lock already exists
 */
export function createLock(lockFile, info) {
  const tmp = `${lockFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(info, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.linkSync(tmp, lockFile);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * True when the lock's pid is still a simulator run. A pid alone is not enough: the lock outlives
 * a reboot, and the number can be reused by any other process, which would lock the worktree for
 * good. So a live pid counts only when its command line names the simulator; when `ps` cannot
 * answer, it counts as alive (refusing is the safe side, and the message names the lock).
 */
export function simulatorAlive(pid, commandOf = psCommand) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err.code !== 'EPERM') return false;
  }
  const command = commandOf(pid);
  return command === null || command.includes('simulate-next-week');
}

/** The command line of a pid, '' when no such process, null when `ps` cannot answer. */
function psCommand(pid) {
  try {
    return execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).trim();
  } catch (err) {
    return err.status === 1 ? '' : null;
  }
}

/**
 * The only files a run creates in the shared folder: the attempts ledger (scenario E, when main
 * has none), a killed writer's temporary file (`.<name>.<pid>.tmp`, lib/atomic.mjs) and a killed
 * recovery's (`<name>.recover.tmp`). Recovery removes these and nothing else: any other file
 * there is a person's, so recovery stops and names it.
 */
export function isRunCreated(name) {
  return (
    name === 'etf-snapshot-attempts.jsonl' ||
    /^\..+\.\d+\.tmp$/.test(name) ||
    /\.recover\.tmp$/.test(name)
  );
}

/**
 * @returns {{ state: 'none' } | { state: 'running' | 'interrupted', lock: object } |
 *   { state: 'corrupt', reason: string }}
 */
export function lockState(lockFile, alive = simulatorAlive) {
  let text;
  try {
    text = fs.readFileSync(lockFile, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return { state: 'none' };
    throw err;
  }
  let lock;
  try {
    lock = JSON.parse(text);
  } catch {
    return { state: 'corrupt', reason: 'not JSON' };
  }
  if (
    !Number.isInteger(lock?.pid) ||
    typeof lock?.head !== 'string' ||
    !Array.isArray(lock?.manifest)
  )
    return { state: 'corrupt', reason: 'missing pid, head or manifest' };
  return { state: alive(lock.pid) ? 'running' : 'interrupted', lock };
}

/** Remove the lock (a normal, clean end). */
export function releaseLock(lockFile) {
  fs.rmSync(lockFile, { force: true });
}

/** A manifest path is safe to write only inside the repository and inside the allowed set. */
function safeRel(rel, allowed) {
  return (
    typeof rel === 'string' &&
    rel.length > 0 &&
    !path.isAbsolute(rel) &&
    !rel.split(/[\\/]/).includes('..') &&
    allowed(rel)
  );
}

/**
 * Undo an interrupted run: every manifest path is written back from HEAD, the files a run creates
 * in the shared folder are removed (isRunCreated; any other new entry stops the recovery before
 * anything is written), every hash is checked, and only then is the lock removed.
 *
 * @param {{ lockFile: string, lock: object, head: string, repoRoot: string, sharedRel: string,
 *   allowed: (rel: string) => boolean, showHead: (rel: string) => Buffer }} io
 * @returns {{ ok: true, rewritten: string[], removed: string[] } | { ok: false, reason: string }}
 */
export function recoverFromLock({ lockFile, lock, head, repoRoot, sharedRel, allowed, showHead }) {
  if (lock.head !== head)
    return { ok: false, reason: `the lock was taken at ${lock.head}, HEAD is now ${head}` };
  const bad = lock.manifest.find(
    (e) => !safeRel(e?.path, allowed) || !/^[0-9a-f]{64}$/.test(e?.sha256 ?? '')
  );
  if (bad)
    return { ok: false, reason: `the lock names a path it may not write: ${JSON.stringify(bad)}` };
  const fromHead = new Map();
  for (const e of lock.manifest) {
    const buf = showHead(e.path);
    if (sha256(buf) !== e.sha256)
      return { ok: false, reason: `HEAD's ${e.path} is not the file the run started from` };
    fromHead.set(e.path, buf);
  }
  const named = new Set(lock.manifest.map((e) => e.path));
  const sharedAbs = path.join(repoRoot, sharedRel);
  const created = fs
    .readdirSync(sharedAbs, { withFileTypes: true })
    .filter((d) => !named.has(path.join(sharedRel, d.name)));
  // Only what a run creates is removed; anything else there is a person's (a new file made after
  // the crash, a folder, an editor's file), so nothing is changed and the person looks.
  const theirs = created.filter((d) => !d.isFile() || !isRunCreated(d.name));
  if (theirs.length)
    return {
      ok: false,
      reason: `not created by a simulator run, so recovery will not delete: ${theirs
        .map((d) => path.join(sharedRel, d.name))
        .join(', ')}; move them out of the folder, then recover again`,
    };
  const rewritten = [];
  for (const [rel, buf] of fromHead) {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs) && fs.readFileSync(abs).equals(buf)) continue;
    const tmp = `${abs}.recover.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, abs);
    rewritten.push(rel);
  }
  // Listed again after the rewrite: a killed recovery's `<name>.recover.tmp` was renamed away by it.
  const removed = [];
  for (const d of fs.readdirSync(sharedAbs, { withFileTypes: true })) {
    const rel = path.join(sharedRel, d.name);
    if (named.has(rel) || !d.isFile() || !isRunCreated(d.name)) continue;
    fs.rmSync(path.join(sharedAbs, d.name), { force: true });
    removed.push(rel);
  }
  for (const e of lock.manifest) {
    const abs = path.join(repoRoot, e.path);
    if (!fs.existsSync(abs) || sha256(fs.readFileSync(abs)) !== e.sha256)
      return { ok: false, reason: `${e.path} does not match the lock after recovery` };
  }
  releaseLock(lockFile);
  return { ok: true, rewritten, removed };
}
