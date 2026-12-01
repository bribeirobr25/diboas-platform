/**
 * ⛑ LEDGER-CHAR-1 · when a recorded case may change (plan P12b B7, B8; register 5.1008).
 *
 * S1a proved the ledger's split changes nothing, so a recorded case could never change. S1b and S1c
 * change behaviour on purpose: such a case is re-recorded BY NAME, and its manifest entry carries the
 * register id that says why (`regenerationRegisterId`). Three pure rules, no I/O:
 * - `frozenProblem`: in the suite, a case whose hash is not the frozen one needs a valid marker;
 * - `permitRegenerations`: in CI, which changed recordings the PR's manifest explains;
 * - `updateProblem`: in the update script, what it refuses before it writes anything.
 * Own-property lookups only, so an id such as `toString` is never mistaken for a built-in.
 */
import { createHash } from 'node:crypto';

/** A register id, as `PENDING_ALL.md` writes it. */
export const REGISTER_ID = /^5\.\d+$/;

const has = (object, key) =>
  object !== null && typeof object === 'object' && Object.hasOwn(object, key);
const entryOf = (manifest, family, id) =>
  has(manifest, family) && has(manifest[family], id) ? manifest[family][id] : undefined;

/**
 * @param {string | undefined} frozenHash the hash anchored in `frozen.json`, when the case has one
 * @param {{ exact: string, regenerationRegisterId?: string } | undefined} entry
 * @returns {string | null} what is wrong, or null
 */
export function frozenProblem(frozenHash, entry) {
  if (!entry) return 'no manifest entry';
  const marker = entry.regenerationRegisterId;
  // A marker on an unchanged case is allowed: reverting a regeneration re-records the old behaviour.
  if (marker !== undefined && !(typeof marker === 'string' && REGISTER_ID.test(marker)))
    return `"${marker}" is not a register id (5.<number>)`;
  if (frozenHash !== undefined && entry.exact !== frozenHash && marker === undefined)
    return 'its hash is not the frozen one and it names no register id';
  return null;
}

const hashOf = (recording) =>
  createHash('sha256')
    .update(JSON.stringify(recording, null, 2))
    .digest('hex');
const numberOf = (marker) => Number(marker.slice(2));

/**
 * A changed recording is permitted in two ways, and only these:
 * - `named`: its id is in both recordings and both manifests, the head's `exact` moved and carries a
 *   valid marker, and the head's recording hashes to exactly that `exact` (so an old marker cannot
 *   cover a new, accidental change);
 * - `restored`: its `exact` did not move, the head's recording hashes to it and the base's does not.
 *   An accident reached main (two PRs each green alone), and this PR brings the recorded behaviour back.
 * A marker that changed alone (`marker`) is listed, so no register id appears on main unseen.
 * A hash that moved by name while the recording did not change (`inputs`) is a harness, recorder or
 * case-input edit: the base's judge cannot see it, so the suite checks it and this only lists it.
 * The base's own recording must be the one its manifest names (or be restored here): a recorder that
 * drops something from BOTH recordings, or a main that drifted, is named instead of passing.
 * A permitted case is REPLACED by the base's in what is compared, never removed: `compareRecordings`
 * keeps its floor.
 *
 * @param {Record<string, Record<string, unknown>>} base
 * @param {Record<string, Record<string, unknown>>} head
 * @param {Record<string, Record<string, any>>} baseManifest
 * @param {Record<string, Record<string, any>>} headManifest
 */
export function permitRegenerations(base, head, baseManifest, headManifest) {
  const problems = [];
  const permitted = [];
  const compared = Object.fromEntries(
    Object.entries(head).map(([family, cases]) => [family, { ...cases }])
  );
  for (const [family, entries] of Object.entries(baseManifest))
    for (const [id, before] of Object.entries(entries)) {
      const after = entryOf(headManifest, family, id);
      if (!after) {
        problems.push(`${family} · ${id}: missing from the PR's manifest`);
        continue;
      }
      const moved = after.exact !== before.exact;
      const marker = after.regenerationRegisterId;
      if (moved && !(typeof marker === 'string' && REGISTER_ID.test(marker))) {
        problems.push(`${family} · ${id}: its hash moved and names no register id`);
        continue;
      }
      if (!has(base, family) || !has(base[family], id)) continue;
      if (!has(head, family) || !has(head[family], id)) continue;
      const changed = JSON.stringify(head[family][id]) !== JSON.stringify(base[family][id]);
      const from = before.regenerationRegisterId ?? null;
      const walk = after.row === 'walk';
      if (!moved) {
        const restored = changed && hashOf(head[family][id]) === after.exact;
        if (!restored) {
          if (hashOf(base[family][id]) !== before.exact)
            problems.push(
              `${family} · ${id}: main's own recording is not the one its manifest names (restore it first)`
            );
          // Any other change is left for the comparison to fail; a marker alone is only listed.
          if (from !== (marker ?? null))
            permitted.push({
              family,
              id,
              kind: 'marker',
              from,
              to: marker ?? null,
              doubt: null,
              walk,
            });
          continue;
        }
        permitted.push({ family, id, kind: 'restored', from, to: from, doubt: null, walk });
        compared[family][id] = base[family][id];
        continue;
      }
      if (hashOf(base[family][id]) !== before.exact)
        problems.push(
          `${family} · ${id}: main's own recording is not the one its manifest names (restore it first)`
        );
      if (changed && hashOf(head[family][id]) !== after.exact) {
        problems.push(`${family} · ${id}: the PR's recording is not the one its manifest names`);
        continue;
      }
      // Markers stay on main. The same one again, or an older one than main's (a second regeneration
      // undone by a plain revert or a bad squash), must be explained in the PR record.
      const doubt =
        from === null
          ? null
          : from === marker
            ? 'the SAME id as before'
            : numberOf(marker) < numberOf(from)
              ? 'an OLDER id than before'
              : null;
      permitted.push({
        family,
        id,
        kind: changed ? 'named' : 'inputs',
        from,
        to: marker,
        doubt,
        walk,
      });
      if (changed) compared[family][id] = base[family][id];
    }
  return { compared, permitted, problems };
}

/**
 * What an update run may not do, decided before anything is written. `null` when it may go ahead.
 *
 * @param {{ committed: boolean, recorded: boolean, initial: boolean, names: string[], existing: string[], registerId?: string }} run
 * @returns {string | null}
 */
export function updateProblem({ committed, recorded, initial, names, existing, registerId }) {
  if (!committed) return null; // a recording elsewhere (CI, a probe) replaces nothing
  if (initial && recorded)
    return 'CHAR_INITIAL=1 is for the first recording only; the committed goldens exist. Name the cases (CHAR_CASES).';
  if (names.length === 0)
    return recorded
      ? 'the committed goldens exist; name the cases to record (CHAR_CASES), and for a case that exists, why (CHAR_REGISTER_ID).'
      : initial
        ? null
        : 'the first recording needs CHAR_INITIAL=1.';
  const again = names.filter((id) => existing.includes(id));
  if (again.length > 0 && !REGISTER_ID.test(registerId ?? ''))
    return `re-recording ${again.join(', ')} needs CHAR_REGISTER_ID (the register id that explains why, 5.<number>).`;
  return null;
}
