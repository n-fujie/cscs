import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { q } from "@/lib/db";
import { SimulationSchema } from "@/lib/rcs/validation";
import { DEFAULT_CONFIG, MODEL_VERSION, simulate } from "@/lib/rcs/simulator";
import { rateLimit } from "@/lib/rcs/security";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  const runs = await q(`select r.id, r.model_version, r.config, r.seeds, r.results, r.created_at, p.handle created_by from rcs_simulation_runs r left join rcs_profiles p on p.id = r.created_by order by r.created_at desc limit 20`);
  return rjson({ runs, defaults: DEFAULT_CONFIG, modelVersion: MODEL_VERSION });
});

/** Runs the synthetic comparison on the server and stores configuration, seeds and results together. */
export const POST = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  await rateLimit("simulate", me.id);
  const b = await parseBody(req, SimulationSchema);
  const cfg = { ...DEFAULT_CONFIG, researchers: b.researchers, periods: b.periods, seeds: Array.from({ length: b.seeds }, (_, i) => i + 1) };
  const out = simulate(cfg, b.sweep);
  const { 0: row } = await q<{ id: string }>(`insert into rcs_simulation_runs (created_by, model_version, config, seeds, results) values ($1,$2,$3,$4,$5) returning id`,
    [me.id, out.modelVersion, JSON.stringify({ ...cfg, sweep: b.sweep }), cfg.seeds, JSON.stringify(out)]);
  return rjson({ id: row.id, ...out }, 201);
});
