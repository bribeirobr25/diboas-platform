/**
 * ⛑ LEDGER-CHAR-1 · compares each case with its golden (plan P12 §4.2, D11; P12b B6, B7).
 *
 * CANONICAL mode (from S1a PR-3b): the golden must be the one its manifest names (exact and canonical
 * hash), and what runs now must equal it once ids are renamed by the order they were drawn and
 * instants by the order their distinct values were read; every other field exactly. The random walk
 * keeps only hashes of its steps, so it is compared exactly. The three time zones must agree, no case
 * may be missing or extra, and a case whose hash is not its frozen one must name the register id that
 * explains it (S1b and S1c change behaviour by name).
 *
 * This file never writes. In an update run (`pnpm --filter sandbox char:update`) the update
 * setup installs `__charSink`, and observations go to it instead of being compared.
 */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import type { CaseDef, Observation } from './harness';
import { runCase } from './harness';
import { canonicalize, encode } from './recorder';
import { frozenProblem } from '../../../../../../scripts/characterization/regenerations.mjs';
/**
 * The exact hash of every case as PR-1 recorded it, and of the 37 row-9 cases PR-3·0 added before
 * `advanceTime` moves (plan P12b B2). Written by hand from each first recording, and never by tooling
 * (the update setup writes only `goldens/`), so re-recording a golden and its manifest together
 * cannot pass without a register id. New cases may be added; an entry here never changes.
 */
import frozen from './frozen.json';

const FROZEN = frozen as Record<string, Record<string, string>>;

export type Golden = Record<string, { fixed: unknown; advancing: unknown }>;
export interface ManifestEntry {
  row: number | 'preview' | 'walk' | 'core';
  exact: string;
  canonical: string;
  pinnedDefect?: string;
  regenerationRegisterId?: string;
}
export type Manifest = Record<string, Record<string, ManifestEntry>>;

interface Sink {
  collect(family: string, def: CaseDef, fixed: Observation, advancing: Observation): void;
  done(family: string): void;
}

const MODES = ['fixed', 'advancing'] as const;
const ZONES = ['UTC', 'America/Sao_Paulo', 'Europe/Berlin'] as const;

export const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** An observation with its ids and instants renamed by its own timeline (D11). */
const canonicalOf = (o: Observation): string => canonicalize(encode(o), o.timeline);

/** The exact and canonical hashes of one case, as the update run stores them. */
export function hashes(fixed: Observation, advancing: Observation) {
  const text = encode({ fixed, advancing });
  const canonical = canonicalOf(fixed) + canonicalOf(advancing);
  return { exact: sha(text), canonical: sha(canonical) };
}

/** What the recording shows: a throw, an append, a side-store write only, or nothing. */
export function labelOf(o: Observation): string {
  const result = o.result as { throw?: unknown };
  if (result.throw) return 'throw';
  if (
    o.timeline.some(
      ([kind, detail]) => kind === 'append' || (kind === 'count' && detail === 'append')
    )
  )
    return 'emitted';
  if (
    o.timeline.some(
      ([kind, key]) => kind === 'storage.set' && !String(key).startsWith('diboas-ledger')
    )
  )
    return 'effect';
  return 'noop';
}

/** `noop:<reason>` is a noop; the reason is checked against PR-2's decisions, not here. */
const labelKind = (expected: string) => expected.split(':')[0];

/**
 * Only `compareJudge.test.ts` replaces these, to hand `characterize` one defect at a time and watch it
 * fail (it also checks no other file passes them). The families run with the real ones.
 */
interface Seams {
  run: (def: CaseDef) => Promise<Observation>;
  api: {
    describe: (name: string, body: () => void) => void;
    it: (name: string, body: () => unknown, timeoutMs?: number) => void;
    afterAll: (body: () => void) => void;
  };
  frozen: Record<string, Record<string, string>>;
}

async function observe(
  def: CaseDef,
  mode: (typeof MODES)[number],
  run: Seams['run']
): Promise<Observation> {
  const original = process.env.TZ;
  try {
    let first: Observation | null = null;
    for (const zone of ZONES) {
      process.env.TZ = zone;
      const observation = await run({ ...def, clockMode: mode });
      if (!first) first = observation;
      // No command may depend on the machine's time zone.
      else expect(encode(observation), `${def.id} ${mode} in ${zone}`).toBe(encode(first));
    }
    return first!;
  } finally {
    // An unset TZ restored as `process.env.TZ = undefined` would become the string "undefined".
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
}

export function characterize(
  family: string,
  cases: readonly CaseDef[],
  golden: Golden,
  manifest: Manifest,
  options: { timeoutMs?: number; seams?: Partial<Seams> } = {}
): void {
  const run = options.seams?.run ?? runCase;
  const api = options.seams?.api ?? { describe, it, afterAll };
  const anchors = options.seams?.frozen ?? FROZEN;
  const sink = (globalThis as Record<string, unknown>).__charSink as Sink | undefined;
  const entries = manifest[family] ?? {};

  api.describe(`LEDGER-CHAR-1 · ${family}`, () => {
    if (sink) api.afterAll(() => sink.done(family));

    api.it(
      `should hold exactly one golden and one manifest entry per case when ${family} is read`,
      () => {
        if (sink) return;
        const ids = cases.map((c) => c.id);
        expect(new Set(ids).size, 'case ids are unique').toBe(ids.length);
        expect(Object.keys(golden).sort()).toEqual([...ids].sort());
        expect(Object.keys(entries).sort()).toEqual([...ids].sort());
      }
    );

    api.it(`should keep every frozen case when ${family} is compared`, () => {
      if (sink) return;
      const ids = new Set(cases.map((c) => c.id));
      const lost = Object.keys(anchors[family] ?? {}).filter((id) => !ids.has(id));
      expect(lost, 'frozen cases may not be removed').toEqual([]);
    });

    api.it(
      `should name a register id for every case that is not the frozen one in ${family}`,
      () => {
        if (sink) return;
        const ids = new Set([...Object.keys(entries), ...Object.keys(anchors[family] ?? {})]);
        const wrong = [...ids].flatMap((id) => {
          const problem = frozenProblem(anchors[family]?.[id], entries[id]);
          return problem ? [`${id}: ${problem}`] : [];
        });
        expect(wrong).toEqual([]);
      }
    );

    for (const def of cases) {
      api.it(
        `should behave as recorded when ${family} case ${def.id} runs`,
        async () => {
          const fixed = await observe(def, 'fixed', run);
          const advancing = await observe(def, 'advancing', run);
          if (sink) {
            sink.collect(family, def, fixed, advancing);
            return;
          }
          // The hand-written label agrees with what today's code did (plan §4.1).
          expect(labelOf(fixed), `label of ${def.id}`).toBe(labelKind(def.label.expected));
          const recorded = golden[def.id];
          expect(recorded, `golden for ${def.id}`).toBeDefined();
          // The golden itself is unedited: both its hashes are the ones recorded with it.
          const stored = recorded as { fixed: Observation; advancing: Observation };
          expect(sha(encode(recorded)), `manifest hash of ${def.id}`).toBe(entries[def.id]?.exact);
          expect(
            sha(canonicalOf(stored.fixed) + canonicalOf(stored.advancing)),
            `canonical hash of ${def.id}`
          ).toBe(entries[def.id]?.canonical);
          expect(entries[def.id]?.row).toBe(def.row);
          expect(entries[def.id]?.pinnedDefect).toBe(def.pinnedDefect);
          const form = def.compact ? encode : canonicalOf;
          expect(form(fixed)).toBe(form(stored.fixed));
          expect(form(advancing)).toBe(form(stored.advancing));
        },
        options.timeoutMs ?? 5000
      );
    }
  });
}
