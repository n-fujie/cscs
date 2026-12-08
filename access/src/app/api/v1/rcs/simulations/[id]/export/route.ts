import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { route, ApiError } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { q1 } from "@/lib/db";
import { resultsCsv, type ConditionResult } from "@/lib/rcs/simulator";

/**
 * Exports a stored run: inputs, seeds, model version and results, as JSON (everything) or CSV (the
 * condition × metric table). The JSON can be passed to `npm run sim -- --replay file.json`, which reruns
 * the same configuration and seeds with the code in this repository and reports whether results match.
 */
export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  await requireMember(req);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "not_found");
  const run = await q1<{ id: string; model_version: string; config: Record<string, unknown>; seeds: number[]; results: { results: ConditionResult[] } & Record<string, unknown>; created_at: Date }>(
    `select id, model_version, config, seeds, results, created_at from rcs_simulation_runs where id = $1`, [id]);
  if (!run) throw new ApiError(404, "not_found");
  const format = req.nextUrl.searchParams.get("format") ?? "json";
  if (format === "csv") {
    return new NextResponse(resultsCsv(run.results.results), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="rcs-sim-${run.id}.csv"` } });
  }
  const body = {
    kind: "rcs-simulation-export",
    notice: "Synthetic agent model. Results describe the model under its stated assumptions; they are not evidence about real institutions or researchers.",
    runId: run.id, modelVersion: run.model_version, createdAt: run.created_at, config: run.config, seeds: run.seeds,
    code: { file: "src/lib/rcs/simulator.ts", replay: "npm run sim -- --replay <this file>" },
    results: run.results,
  };
  return new NextResponse(JSON.stringify(body, null, 1), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="rcs-sim-${run.id}.json"` } });
});
