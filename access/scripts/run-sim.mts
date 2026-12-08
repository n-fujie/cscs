/**
 * Runs the institution comparison simulator outside the web app and writes a reproducible bundle:
 *   manifest.json  model version, source SHA-256, git commit, seeds, timing
 *   config.json    the full configuration
 *   results.json   every analysis
 *   results.csv    condition × metric table
 *   simulator.ts   a copy of the exact source used
 *
 * Usage
 *   npm run sim -- [--out dir] [--seeds 12] [--researchers 400] [--periods 24] [--full]
 *   npm run sim -- --replay exported.json   (reruns a stored run and reports whether every number matches)
 *
 * --full adds the full factorial over all eight mechanisms (256 cells) and the adverse-condition search.
 * Synthetic model: the results are not evidence about real institutions or researchers.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { adverseSearch, DEFAULT_CONFIG, MECHANISMS, MODEL_VERSION, resultsCsv, simulate, type SimConfig } from "../src/lib/rcs/simulator";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name: string) => args.includes(`--${name}`);
const src = resolve(import.meta.dirname, "../src/lib/rcs/simulator.ts");
const sourceSha = createHash("sha256").update(readFileSync(src)).digest("hex");
let commit = "unknown";
try { commit = execSync("git rev-parse HEAD", { cwd: import.meta.dirname }).toString().trim(); } catch { /* not a git checkout */ }

const replay = opt("replay");
if (replay) {
  const exp = JSON.parse(readFileSync(replay, "utf8"));
  const { sweep = "none", analyses = [], factorial = [], ...cfg } = exp.config as SimConfig & { sweep?: string; analyses?: string[]; factorial?: never[] };
  const a = new Set(analyses);
  const out = simulate(cfg as SimConfig, sweep as never, { placebo: a.has("placebo"), ablation: a.has("ablation"), ruleMethods: a.has("ruleMethods"), allocation: a.has("allocation"), factorial });
  const same = JSON.stringify(out.results) === JSON.stringify(exp.results.results);
  console.log(JSON.stringify({ replayOf: exp.runId, storedModel: exp.modelVersion, currentModel: MODEL_VERSION, sourceSha, commit, mainResultsIdentical: same }, null, 1));
  process.exit(same ? 0 : 1);
}

const cfg: SimConfig = {
  ...DEFAULT_CONFIG,
  seeds: Array.from({ length: Number(opt("seeds") ?? DEFAULT_CONFIG.seeds.length) }, (_, i) => i + 1),
  researchers: Number(opt("researchers") ?? DEFAULT_CONFIG.researchers),
  periods: Number(opt("periods") ?? DEFAULT_CONFIG.periods),
};
const out = resolve(opt("out") ?? `sim-out/${new Date().toISOString().replace(/[:.]/g, "-")}`);
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const res = simulate(cfg, "none", { placebo: true, ablation: true, ruleMethods: true, allocation: true, factorial: flag("full") ? [...MECHANISMS] : [] });
const adverse = flag("full") ? adverseSearch(cfg) : null;
const manifest = { kind: "rcs-simulation-bundle", modelVersion: MODEL_VERSION, sourceFile: "src/lib/rcs/simulator.ts", sourceSha256: sourceSha, gitCommit: commit, seeds: cfg.seeds, full: flag("full"), seconds: (Date.now() - t0) / 1000, notice: res.notice };
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
writeFileSync(join(out, "config.json"), JSON.stringify(cfg, null, 1));
writeFileSync(join(out, "results.json"), JSON.stringify({ ...res, adverse }, null, 1));
writeFileSync(join(out, "results.csv"), resultsCsv(res.results));
copyFileSync(src, join(out, "simulator.ts"));
console.log(`wrote ${out} in ${manifest.seconds}s (model ${MODEL_VERSION}, source ${sourceSha.slice(0, 12)}, commit ${commit.slice(0, 12)})`);
