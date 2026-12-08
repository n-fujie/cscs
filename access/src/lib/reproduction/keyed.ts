import { createHash } from "node:crypto";

/**
 * The RSRS supplement's keyed draws, reproduced bit for bit so the app's scheduler and the Python
 * supplement can run on the same inputs. In rsrs_composite.py:
 *
 *   def draw(*keys): return int.from_bytes(hashlib.sha256(repr(keys).encode()).digest()[:8],'big')/2**64
 *
 * `repr` of a tuple of ints and short ASCII strings is "(0, 1, 2, 'a')"; a one-element tuple is "(0,)".
 * Server/test only (node:crypto).
 */
export function pyRepr(keys: (number | string)[]): string {
  const parts = keys.map((k) => (typeof k === "number" ? String(k) : `'${k}'`));
  return parts.length === 1 ? `(${parts[0]},)` : `(${parts.join(", ")})`;
}

export function draw(...keys: (number | string)[]): number {
  const d = createHash("sha256").update(pyRepr(keys), "utf8").digest();
  // 8 bytes big-endian / 2^64, as a double: same rounding as Python's int / float division.
  return Number(d.readBigUInt64BE(0)) / 2 ** 64;
}

export type KeyedJob = { bundle: [number, number]; cost: number }[];

/** Book V §12.12: five jobs, three keyed bundles each, four components of capacity two, budget eight. */
export function keyedInstance(seed: number): KeyedJob[] {
  const jobs: KeyedJob[] = [];
  for (let j = 0; j < 5; j++) {
    const opts: KeyedJob = [];
    for (let k = 0; k < 3; k++) {
      const a = Math.floor(draw(seed, j, k, "a") * 4);
      const b = (a + 1 + Math.floor(draw(seed, j, k, "b") * 3)) % 4;
      const cost = 1 + Math.floor(draw(seed, j, k, "cost") * 4);
      opts.push({ bundle: [a, b], cost });
    }
    jobs.push(opts);
  }
  return jobs;
}

/** Exact ready-batch optimum (memoised recurrence: skip a job or take one admissible bundle). */
export function exactCompletions(jobs: KeyedJob[], cap = [2, 2, 2, 2], budget = 8): number {
  const memo = new Map<string, number>();
  const best = (i: number, c: number[], b: number): number => {
    if (i === jobs.length) return 0;
    const key = `${i}|${c.join(",")}|${b}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let ans = best(i + 1, c, b);
    for (const { bundle, cost } of jobs[i]) {
      if (cost <= b && bundle.every((x) => c[x] > 0)) {
        const cc = [...c];
        for (const x of bundle) cc[x]--;
        ans = Math.max(ans, 1 + best(i + 1, cc, b - cost));
      }
    }
    memo.set(key, ans);
    return ans;
  };
  return best(0, cap, budget);
}

/** Cost-first greedy over (cost, job, bundle) in Python tuple order, on the identical feasible set. */
export function greedyCompletions(jobs: KeyedJob[], cap = [2, 2, 2, 2], budget = 8): number {
  const c = [...cap];
  let b = budget;
  const seen = new Set<number>();
  const order = jobs.flatMap((opts, j) => opts.map((o) => ({ cost: o.cost, j, z: o.bundle })))
    .sort((x, y) => x.cost - y.cost || x.j - y.j || x.z[0] - y.z[0] || x.z[1] - y.z[1]);
  for (const { cost, j, z } of order) {
    if (seen.has(j) || cost > b || z.some((x) => c[x] <= 0)) continue;
    seen.add(j); b -= cost;
    for (const x of z) c[x]--;
  }
  return seen.size;
}

/** Table 10 on the book's own 64 keyed instances. */
export function keyedBenchmark(instances = 64) {
  const rows = Array.from({ length: instances }, (_, seed) => {
    const jobs = keyedInstance(seed);
    const greedy = greedyCompletions(jobs), exact = exactCompletions(jobs);
    if (greedy > exact) throw new Error("greedy exceeded exact");
    return { seed, greedy, exact, gap: exact - greedy };
  });
  const mean = (k: "greedy" | "exact") => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  return { rows, meanGreedy: mean("greedy"), meanExact: mean("exact"), positiveRegret: rows.filter((r) => r.gap > 0).length, equal: rows.filter((r) => r.gap === 0).length };
}
