/** Types for `regenerations.mjs` (plan P12b B7, B8). */
export declare const REGISTER_ID: RegExp;
interface Entry {
  exact: string;
  row?: number | string;
  regenerationRegisterId?: string;
}
type Recordings = Record<string, Record<string, unknown>>;
type Entries = Record<string, Record<string, Entry>>;
export declare function frozenProblem(
  frozenHash: string | undefined,
  entry: Entry | undefined
): string | null;
export interface Permitted {
  family: string;
  id: string;
  kind: 'named' | 'restored' | 'inputs' | 'marker';
  from: string | null;
  to: string | null;
  doubt: string | null;
  walk: boolean;
}
export declare function permitRegenerations(
  base: Recordings,
  head: Recordings,
  baseManifest: Entries,
  headManifest: Entries
): { compared: Recordings; permitted: Permitted[]; problems: string[] };
export declare function updateProblem(run: {
  committed: boolean;
  recorded: boolean;
  initial: boolean;
  names: string[];
  existing: string[];
  registerId?: string;
}): string | null;
