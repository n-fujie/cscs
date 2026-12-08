/**
 * Phase 11 §5: the Python reproduction and the in-app code run on the same inputs.
 * research/reproduce.py executes the RSRS supplement (vendored unchanged) and NumPy Experiment Q into a
 * temporary directory; this file compares its outputs with the TypeScript the app runs.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountingModel } from "@/lib/rsrs/core";
import { groverDensity, TABLE3 } from "@/lib/atlas/core";
import { keyedBenchmark, pyRepr } from "@/lib/reproduction/keyed";
import { EXPERIMENTS, reproductionSummary } from "@/lib/reproduction/registry";

/** The first interpreter that can import NumPy (REPRO_PYTHON overrides): a Homebrew upgrade can move `python3` to a version without it. */
const PY = [process.env.REPRO_PYTHON, "python3", "python3.14", "python3.13", "python3.12", "/usr/bin/python3"].filter(Boolean)
  .find((p) => spawnSync(p!, ["-I", "-c", "import numpy"], { encoding: "utf8" }).status === 0) ?? null;
const python = PY !== null;
let out = "";
type Check = { name: string; book: unknown; computed: unknown; ok: boolean };
let report: { experiments: { id: string; classification: string; all_match: boolean; checks: Check[] }[] };

function csv(file: string) {
  const [head, ...lines] = readFileSync(path.join(out, "run", file), "utf8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
}

describe.skipIf(!python)("Python ↔ app reproduction bridge", () => {
  beforeAll(() => {
    out = mkdtempSync(path.join(tmpdir(), "cscs-repro-"));
    execFileSync(PY!, ["-I", path.resolve("research/reproduce.py"), "--out", out], { stdio: "pipe", timeout: 600_000 });
    report = JSON.parse(readFileSync(path.join(out, "report.json"), "utf8"));
  }, 600_000);
  afterAll(() => { if (out) rmSync(out, { recursive: true, force: true }); });

  it("regenerates the ten supplement CSVs byte for byte", () => {
    const row = report.experiments.find((e) => e.id === "V-supplement-csv")!;
    expect(row.checks).toHaveLength(10);
    expect(row.checks.filter((c) => !c.ok)).toEqual([]);
  });

  it("every printed Book V §12 value is recomputed from the CSVs and none is adjusted", () => {
    const rows = report.experiments.filter((e) => e.id.startsWith("V-12"));
    expect(rows.length).toBe(13);
    for (const r of rows) {
      expect(r.checks.filter((c) => !c.ok), r.id).toEqual([]);
      expect(r.classification).toBe("exact_reproduction");
    }
    // the registry says the same thing as the report, row by row
    for (const r of rows) expect(EXPERIMENTS.find((e) => e.id === r.id)?.cls, r.id).toBe(r.classification);
  });

  it("Table 2: the app's accountingModel equals rsrs_model.py on all 192 records", () => {
    const py = csv("rsrs_results.csv");
    const label: Record<string, string> = { Professional: "professional", Market: "market", "Capital AI": "capital_ai", "Central AI": "central_ai", Distributed: "distributed", RSRS: "rsrs" };
    const ts = accountingModel();
    expect(ts.records).toBe(py.length);
    expect(ts.violations).toEqual([]);
    const means = Object.fromEntries(ts.means.map((m) => [m.policy, m]));
    for (const [pyName, tsName] of Object.entries(label)) {
      const r = py.filter((x) => x.policy === pyName);
      const m = (k: string) => r.reduce((s, x) => s + Number(x[k]), 0) / r.length;
      expect(means[tsName].human).toBeCloseTo(m("human"), 12);
      expect(means[tsName].unmet).toBeCloseTo(m("unmet"), 12);
      expect(means[tsName].free).toBeCloseTo(m("free"), 12);
      expect(means[tsName].access).toBeCloseTo(m("access"), 12);
    }
  });

  it("Table 10: the app's keyed instances and solvers equal rsrs_composite.py on each of the 64 instances", () => {
    expect(pyRepr([0, 1, 2, "a"])).toBe("(0, 1, 2, 'a')");
    const py = csv("rsrs_exact_results.csv");
    const ts = keyedBenchmark(64);
    expect(ts.rows.map((r) => [r.seed, r.greedy, r.exact])).toEqual(py.map((r) => [Number(r.seed), Number(r.greedy), Number(r.exact)]));
    expect([ts.meanGreedy, ts.meanExact, ts.positiveRegret, ts.equal]).toEqual([3.4375, 3.90625, 29, 35]);
  });

  it("Experiment Q: the app's groverDensity equals the NumPy density matrix on all 224 evaluations (classical simulation)", () => {
    const g = JSON.parse(readFileSync(path.join(out, "grover.json"), "utf8")) as { execution: string; evaluations: { n: number; lambda: number; mark: number; p: number }[] };
    expect(g.execution).toBe("classical_simulation");
    expect(g.evaluations).toHaveLength(224);
    for (const e of g.evaluations) expect(Math.abs(groverDensity(e.n, e.mark, e.lambda).p - e.p)).toBeLessThan(1e-12);
    const q = report.experiments.find((e) => e.id === "VI-6-Q")!;
    expect(q.checks.filter((c) => !c.ok)).toEqual([]);
    expect(TABLE3[5][3]).toBe(0.999182);
  });
});

describe("reproduction registry", () => {
  it("classifies every experiment named in the Phase 11 brief, and names what is missing for anything not reproduced", () => {
    for (const id of ["III-study-II", "III-study-VII", "IV-10-4-queue", "IV-10-6-continuity", "V-12-T6", "VI-7-P", "VII-4-cdt-216", "R-panel-2", "VII-5-successor-robots"]) {
      expect(EXPERIMENTS.some((e) => e.id === id), id).toBe(true);
    }
    for (const e of EXPERIMENTS.filter((x) => x.cls === "not_reproducible")) expect(e.missing, e.id).toBeTruthy();
    const s = reproductionSummary();
    expect(s.byClass.exact_reproduction).toBeGreaterThan(10);
    expect(s.byClass.not_reproducible).toBeGreaterThan(5);
    expect(new Set(EXPERIMENTS.map((e) => e.id)).size).toBe(EXPERIMENTS.length);
  });
  it("no quantum row claims hardware", () => {
    const q = EXPERIMENTS.find((x) => x.id === "VI-6-Q")!;
    expect(q.differences).toMatch(/No quantum processor was used/);
    for (const e of EXPERIMENTS) expect(`${e.title} ${e.code}`, e.id).not.toMatch(/quantum (hardware|processor|device) (run|verified|tested)/i);
  });
});
