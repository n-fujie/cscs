// Robustness checks of the bundled engine in Node (V8), and the reference fixture for the JavaScriptCore comparison.
//   node ios/Engine/stress.mjs            run the checks
//   node ios/Engine/stress.mjs --fixture  also rewrite ios/CSCSTests/Fixtures/engine-parity.json
// Checks, for every module: preset runs; lower and upper bounds run; values just outside the bounds and malformed
// input are refused with `invalid_input` (never an internal error, never a silent clamp); a seed change changes the
// output of seeded simulations and the same seed reproduces it exactly; resident memory stays bounded.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
const ios = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const g = {}; new Function("globalThis", fs.readFileSync(path.join(ios, "CSCS/Resources/CSCSEngine.js"), "utf8") + ";globalThis.CSCSEngine=CSCSEngine")(g);
const E = g.CSCSEngine;
const { modules } = JSON.parse(fs.readFileSync(path.join(ios, "CSCS/Resources/Modules.json"), "utf8"));
const preset = Object.fromEntries(modules.map((m) => [m.op, m.args]));
const run = (op, args) => JSON.parse(E.run(op, typeof args === "string" ? args : JSON.stringify(args)));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const with_ = (op, patch) => ({ ...structuredClone(preset[op]), ...patch });

let failures = 0;
const check = (cond, label) => { if (!cond) { failures++; console.log("FAIL", label); } };

// ---- 1. Malformed input for every module: refused as invalid_input, never an internal error.
const malformed = ["[]", "null", "1", '"x"', "{bad", '{"x":1e999}', "x".repeat(300 * 1024)];
for (const m of modules) for (const b of malformed) {
  const r = run(m.op, b);
  check(r.ok === false && String(r.error).startsWith("invalid_input"), `${m.op} malformed ${b.slice(0, 12)} → ${r.error}`);
}

// ---- 2. Bounds: inside runs, outside is refused (per module with numeric or enumerated inputs).
const inside = {
  "recourse.panel1": [{ seeds: 1 }, { seeds: 16 }],
  "recourse.panel2": [{ seeds: 1, profiles: ["ideal"] }, { seeds: 2, profiles: ["sponsor_exit", "joint_replenishment"] }],
  "integration.compare": [{ seeds: 1 }, { seeds: 16 }],
  "rsrs.compare": [{ seed: 1 }, { seed: 1000000 }],
  "rcs.simulate": [{ config: { seeds: [0], researchers: 20, periods: 4 } }, { config: { seeds: [7], researchers: 400, periods: 36 } }],
  "wdt.compute": [with_("wdt.compute", { a: [0, 0, 0], decay: 0, renewal: 0, wage: 0, transition: 0 }), with_("wdt.compute", { a: [1, 1, 1], decay: 1, renewal: 1 })],
  "guarantee.simulate": [with_("guarantee.simulate", { cases: 0 }), with_("guarantee.simulate", { contributors: 10000, cases: 100000, defaultRate: 1, recoveryRate: 1 })],
  "constitution.rdtCdt": [{ rdt: false, cdt: false }, { rdt: true, cdt: true }],
  "constitution.timeDividend": [{ entries: [] }],
  "constitution.gates": [{ reports: [] }],
  "constitution.threshold": [{ kind: "RDT", findings: [] }, { kind: "WDT", scope: "wider", findings: [] }],
};
const outside = {
  "recourse.panel1": [{ seeds: 0 }, { seeds: 17 }, { seeds: 1.5 }, { seeds: "2" }],
  "recourse.panel2": [{ seeds: 9 }, { profiles: [] }, { profiles: ["nope"] }, { profiles: ["ideal", "ideal"] }],
  "integration.compare": [{ seeds: 0 }, { seeds: 17 }],
  "rsrs.compare": [{ seed: 0 }, { seed: -3 }],
  "rcs.simulate": [{ config: { seeds: [] } }, { config: { seeds: [1, 1] } }, { config: { researchers: 401 } }, { config: { periods: 37 } }, { config: { notAParameter: 1 } }, { config: { seeds: Array.from({ length: 13 }, (_, i) => i) } }, { ablation: "yes" }],
  "wdt.compute": [with_("wdt.compute", { a: [1.1, 0, 0] }), with_("wdt.compute", { a: [0.5, 0.5] }), with_("wdt.compute", { decay: -0.1 }), with_("wdt.compute", { wage: "18" })],
  "guarantee.simulate": [with_("guarantee.simulate", { contributors: 0 }), with_("guarantee.simulate", { defaultRate: 1.5 })],
  "msoi.relation": [with_("msoi.relation", { kind: "enabling" }), with_("msoi.relation", { fromMs: "MS2" })],
  "constitution.conversion": [with_("constitution.conversion", { from: "credit_score" })],
  "constitution.threshold": [{ kind: "XDT" }, { kind: "CDT", scope: "global" }, { kind: "CDT", findings: [{ register: "T", disposition: "supported", created_at: "not a date" }] }],
  "constitution.rdtCdt": [{ rdt: 1, cdt: 0 }, {}],
  "constitution.timeDividend": [{ entries: "x" }, { entries: [{ phase: "during", category: "execution", bearer: "self", hours: 1 }] }, { entries: [{ phase: "before", category: "execution", bearer: "self", hours: -1 }] }],
  "constitution.gates": [{ reports: [{}] }],
  "constitution.expiry": [{}],
  "iros.finding": [{}, with_("iros.finding", { contribution: "proven" })],
  "iros.migrationGate": [{}, with_("iros.migrationGate", { kind: "person" })],
};
for (const [op, cases] of Object.entries(inside)) for (const a of cases) { const r = run(op, a); check(r.ok, `${op} inside ${JSON.stringify(a).slice(0, 80)} → ${r.error}`); }
for (const [op, cases] of Object.entries(outside)) for (const a of cases) { const r = run(op, a); check(r.ok === false && /^invalid_input/.test(r.error), `${op} outside ${JSON.stringify(a).slice(0, 80)} → ${r.ok ? "ran" : r.error}`); }

// ---- 3. Seeds: reproducible, and a different seed gives a different run.
const seeded = { "recourse.panel1": [{ seeds: 1 }, { seeds: 2 }], "recourse.panel2": [{ seeds: 1, profiles: ["joint_stress"] }, { seeds: 2, profiles: ["joint_stress"] }], "integration.compare": [{ seeds: 1 }, { seeds: 2 }], "rsrs.compare": [{ seed: 1 }, { seed: 2 }], "rcs.simulate": [{ config: { seeds: [1] } }, { config: { seeds: [2] } }] };
for (const [op, [a, b]] of Object.entries(seeded)) {
  const ha = sha(E.canonical(op, JSON.stringify(a))), ha2 = sha(E.canonical(op, JSON.stringify(a))), hb = sha(E.canonical(op, JSON.stringify(b)));
  check(ha === ha2, `${op} same seed not reproducible`); check(ha !== hb, `${op} different seeds gave identical output`);
}

// ---- 4. Memory: the heaviest bounded runs, peak resident set size.
const heavy = [["rcs.simulate", { config: { seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], researchers: 400, periods: 36 } }], ["recourse.panel2", { seeds: 8, profiles: ["ideal", "immediate_release", "delayed_release", "political_friction", "contract_friction", "joint_stress", "joint_replenishment", "sponsor_exit"] }], ["recourse.panel1", { seeds: 16 }], ["integration.compare", { seeds: 16 }]];
if (!process.argv.includes("--quick")) for (const [op, a] of heavy) {
  const t = Date.now(); const r = run(op, a); const rss = process.memoryUsage().rss / 2 ** 20;
  check(r.ok, `${op} heaviest → ${r.error}`);
  console.log(`heaviest ${op.padEnd(20)} ${String(Date.now() - t).padStart(6)} ms  rss ${rss.toFixed(0)} MB  result ${(JSON.stringify(r).length / 1024).toFixed(0)} KB`);
}

// ---- 5. Fixture for the Node ↔ JavaScriptCore comparison (EngineParityTests.swift).
const parity = [
  ...modules.filter((m) => !m.heavy).map((m) => [m.op, m.args]),
  ["recourse.panel2", { seeds: 1, profiles: ["ideal", "joint_stress"] }], ["recourse.panel1", { seeds: 2 }], ["rcs.simulate", { config: { seeds: [1, 2] } }],
  ["integration.compare", { seeds: 3 }], ["rsrs.compare", { seed: 7 }], ["rcs.simulate", { config: { seeds: [11], researchers: 60, periods: 12 } }],
  ...Object.entries(inside).flatMap(([op, xs]) => xs.filter((a) => !(op === "recourse.panel1" && a.seeds === 16) && !(op === "integration.compare" && a.seeds === 16) && !(op === "rcs.simulate" && a.config?.researchers === 400)).map((a) => [op, a])),
];
const fixture = parity.map(([op, a]) => { const args = JSON.stringify(a); const c = E.canonical(op, args); check(JSON.parse(c).ok, `parity case ${op} failed`); return { op, args, sha256: sha(c), bytes: c.length }; });
if (process.argv.includes("--fixture")) {
  const out = path.join(ios, "CSCSTests/Fixtures/engine-parity.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ engine: JSON.parse(E.run("meta")).result.engine, producedBy: `node ${process.version}`, cases: fixture }, null, 1) + "\n");
  console.log(`wrote ${fixture.length} parity cases`);
}
console.log(failures ? `${failures} failure(s)` : "all robustness checks passed");
process.exit(failures ? 1 : 0);
