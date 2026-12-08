// Bundles the web build's theory modules into one script for JavaScriptCore (no Node APIs, no network).
// Run from the repo:  node ios/Engine/build.mjs   (uses access/node_modules/esbuild)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../access/package.json"));
const esbuild = require("esbuild");
await esbuild.build({
  entryPoints: [path.join(here, "entry.ts")],
  bundle: true, format: "iife", globalName: "CSCSEngine", platform: "neutral", target: "es2020",
  outfile: path.join(here, "../CSCS/Resources/CSCSEngine.js"), legalComments: "none", minify: false,
  alias: { "@": path.join(here, "../../access/src") }, logLevel: "warning",
});
console.log("built ios/CSCS/Resources/CSCSEngine.js");
