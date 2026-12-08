import "server-only";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { DEFAULT_PARAMS, MODEL_VERSION, seedList, simulate, stableJson, type Params } from "./sim";
import type { RunSchema } from "./validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const hashResult = (r: unknown) => createHash("sha256").update(stableJson(r)).digest("hex");

export async function listRuns() {
  return q<{ id: string; label: string; model_version: string; seeds: number[]; result_hash: string; created_at: Date }>(
    `select id, label, model_version, seeds, result_hash, created_at from ix_runs order by created_at desc limit 100`);
}

/** Computes on the server (never trusts a client's results), stores the bundle and puts it on the hash chain. */
export async function createRun(meId: string, userId: string, body: z.infer<typeof RunSchema>) {
  const params: Params = { ...DEFAULT_PARAMS, ...body.params };
  if (params.incumbents >= params.n) throw new ApiError(400, "invalid_params");
  const seeds = seedList(body.seeds);
  const results = simulate(params, seeds);
  const hash = hashResult(results);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into ix_runs (model_version, label, params, seeds, result_hash, results, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [MODEL_VERSION, body.label, JSON.stringify(params), seeds, hash, JSON.stringify(results), meId]);
    await record(c, "ix_run", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "ix.run.create", targetType: "ix_run", targetId: rows[0].id }, c);
    return { id: rows[0].id, resultHash: hash };
  });
}

/** Replays a stored run with the current code and reports whether the result is byte-identical. */
export async function replayRun(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "run_not_found");
  const r = await q1<{ id: string; label: string; model_version: string; params: Params; seeds: number[]; result_hash: string; results: unknown; created_at: Date }>(`select * from ix_runs where id = $1`, [id]);
  if (!r) throw new ApiError(404, "run_not_found");
  const sameModel = r.model_version === MODEL_VERSION;
  const replayHash = sameModel ? hashResult(simulate(r.params, r.seeds)) : null;
  return { run: r, replay: { sameModel, replayHash, identical: replayHash === r.result_hash } };
}
