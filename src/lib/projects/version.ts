// Version helpers shared by client and server.

/** Digits separated by dots, at least two parts: 1.0, 2.1.3 */
export const VERSION_PATTERN = /^\d+(\.\d+)+$/;

function parts(version: string): number[] {
  return version.split(".").map((p) => Number.parseInt(p, 10) || 0);
}

/** Numeric comparison: compareVersions("10.0", "9.1") > 0 */
export function compareVersions(a: string, b: string): number {
  const pa = parts(a);
  const pb = parts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Next major version that does not exist yet, keeping the number of parts:
 * 1.0 → 2.0, 2.1.3 → 3.0.0. Skips versions already taken.
 */
export function suggestNextVersion(current: string, existing: string[]): string {
  const p = VERSION_PATTERN.test(current) ? parts(current) : [1, 0];
  const taken = new Set(existing);
  let major = p[0] + 1;
  const build = (m: number) => [m, ...p.slice(1).map(() => 0)].join(".");
  while (taken.has(build(major))) major++;
  return build(major);
}
