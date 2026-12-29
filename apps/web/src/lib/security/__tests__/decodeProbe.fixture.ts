// Fixture of decodeGuarded.test.ts: one guarded decode, one open, one inside a function defined in a try block.
export function probe(hash: string) {
  try {
    decodeURIComponent(hash);
    return () => decodeURIComponent(hash);
  } catch {
    return null;
  }
}
export const open = (hash: string) => decodeURIComponent(hash);
