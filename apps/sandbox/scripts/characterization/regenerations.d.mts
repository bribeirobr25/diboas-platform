/** Types for `regenerations.mjs` (plan P12b B7, B8). */
export const REGISTER_ID: RegExp;
interface Entry {
  exact: string;
  regenerationRegisterId?: string;
}
type Recordings = Record<string, Record<string, unknown>>;
type Entries = Record<string, Record<string, Entry>>;
export function frozenProblem(
  frozenHash: string | undefined,
  entry: Entry | undefined
): string | null;
export interface Permitted {
  family: string;
  id: string;
  from: string | null;
  to: string;
  reused: boolean;
  recordingChanged: boolean;
}
export function permitRegenerations(
  base: Recordings,
  head: Recordings,
  baseManifest: Entries,
  headManifest: Entries
): { compared: Recordings; permitted: Permitted[]; problems: string[] };
export function updateProblem(run: {
  committed: boolean;
  recorded: boolean;
  initial: boolean;
  names: string[];
  existing: string[];
  known: string[];
  registerId?: string;
}): string | null;
