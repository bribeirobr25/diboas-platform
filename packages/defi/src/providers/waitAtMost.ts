/**
 * Wait for shared work, but only so long. The work itself goes on: a read that several
 * callers share must not be cut short by the least patient of them (`5.1135`).
 */
export function waitAtMost<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), Math.max(1, ms));
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
