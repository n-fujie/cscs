import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { q } from "@/lib/db";
import { SimulationSchema } from "@/lib/rcs/validation";
import { adverseSearch, DEFAULT_CONFIG, MODEL_VERSION, simulate, type SimConfig } from "@/lib/rcs/simulator";
import { rateLimit } from "@/lib/rcs/security";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  const runs = await q(`select r.id, r.model_version, r.config, r.seeds, r.created_at, p.handle created_by from rcs_simulation_runs r left join rcs_profiles p on p.id = r.created_by order by r.created_at desc limit 20`);
  return rjson({ runs, defaults: DEFAULT_CONFIG, modelVersion: MODEL_VERSION });
});

const ENV_KEYS = ["slotsShare", "allocation", "ruleMethod", "collusion", "guarantorHoursPerPledge", "recognitionRate", "substitutability", "discardRate", "institutionalExclusion", "entryRate"] as const;

/** Runs the synthetic comparison on the server and stores configuration, seeds and results together. */
export const POST = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  await rateLimit("simulate", me.id);
  const b = await parseBody(req, SimulationSchema);
  const env: Partial<SimConfig> = {};
  for (const k of ENV_KEYS) if (b[k] !== null && b[k] !== undefined) (env as Record<string, unknown>)[k] = b[k];
  const cfg: SimConfig = { ...DEFAULT_CONFIG, ...env, researchers: b.researchers, periods: b.periods, seeds: Array.from({ length: b.seeds }, (_, i) => i + 1) };
  const a = new Set(b.analyses);
  // The adverse-condition search runs 48 environments; on the server it uses at most 6 seeds (the CLI has no cap).
  const out = simulate(cfg, b.sweep, { placebo: a.has("placebo"), ablation: a.has("ablation"), ruleMethods: a.has("ruleMethods"), allocation: a.has("allocation"), factorial: b.factorial });
  const adverse = a.has("adverse") ? adverseSearch({ ...cfg, seeds: cfg.seeds.slice(0, 6) }) : null;
  const full = { ...out, adverse };
  const { 0: row } = await q<{ id: string }>(`insert into rcs_simulation_runs (created_by, model_version, config, seeds, results) values ($1,$2,$3,$4,$5) returning id`,
    [me.id, out.modelVersion, JSON.stringify({ ...cfg, sweep: b.sweep, analyses: b.analyses, factorial: b.factorial }), cfg.seeds, JSON.stringify(full)]);
  return rjson({ id: row.id, ...full }, 201);
});
