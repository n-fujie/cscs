// Runs every preset of CSCS/Resources/Modules.json through the built engine (node ios/Engine/check-presets.mjs).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ios = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const g = {}; new Function("globalThis", fs.readFileSync(path.join(ios, "CSCS/Resources/CSCSEngine.js"), "utf8") + ";globalThis.CSCSEngine=CSCSEngine")(g);
const { modules } = JSON.parse(fs.readFileSync(path.join(ios, "CSCS/Resources/Modules.json"), "utf8"));
const ops = JSON.parse(g.CSCSEngine.run("meta", "{}")).result.ops;
let bad = 0;
for (const m of modules) {
  const t = Date.now(); const r = JSON.parse(g.CSCSEngine.run(m.op, JSON.stringify(m.args)));
  if (!r.ok) bad++;
  console.log(`${r.ok ? "ok  " : "FAIL"} ${m.op.padEnd(26)} ${String(Date.now() - t).padStart(5)} ms ${r.ok ? r.kind : r.error}`);
}
const missing = ops.filter((o) => o !== "meta" && !modules.some((m) => m.op === o));
if (missing.length) { console.log("ops without a module:", missing.join(", ")); bad++; }
process.exit(bad ? 1 : 0);
