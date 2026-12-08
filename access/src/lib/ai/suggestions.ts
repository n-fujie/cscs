import "server-only";
import { createHash } from "node:crypto";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { localAiConfig, runAssist, type AssistInput } from "./local";

/** Runs a task on the local model and keeps the result as an unverified suggestion of this member's. */
export async function assist(meId: string, userId: string, input: AssistInput, fetchImpl?: typeof fetch) {
  // Phase 11 §8: the configured model must be a registered, unexpired IROS ai_model agent. A changed
  // model name is a different model; it is refused until registered (and, to replace the old one, an
  // ai_model succession is recorded in IROS).
  const cfg = localAiConfig();
  let modelId: string | null = null;
  if (!("error" in cfg)) {
    const m = await currentModel(cfg.model);
    if (!m) throw new ApiError(409, "ai_model_not_registered", undefined, { model: cfg.model });
    if (m.expired_at) throw new ApiError(409, "ai_model_expired", undefined, { model: cfg.model, reason: m.expiry_reason });
    modelId = m.id;
  }
  const r = await runAssist(input, fetchImpl);
  if (r.status === "unavailable") throw new ApiError(503, "ai_unavailable", undefined, { reason: r.reason });
  if (r.status === "failed") throw new ApiError(502, "ai_failed", undefined, { reason: r.reason, category: r.category, diagnostics: r.diagnostics });
  const sha = createHash("sha256").update(JSON.stringify([input.text, input.textB ?? "", input.items ?? []])).digest("hex");
  // The material itself is not stored: only its hash, the task and the grounded output.
  const row = await q1<{ id: string; created_at: string }>(
    `insert into ai_suggestions (profile_id, task, model, model_id, input_sha256, output, dropped) values ($1,$2,$3,$4,$5,$6,$7) returning id, created_at`,
    [meId, input.task, r.model, modelId, sha, JSON.stringify(r.output), r.dropped]);
  await audit({ actorId: userId, orgId: null, action: "ai.suggestion.created", targetType: "ai_suggestion", targetId: row!.id, detail: { task: input.task, model: r.model } });
  return { id: row!.id, status: "unverified" as const, task: input.task, model: r.model, output: r.output, dropped: r.dropped, relabelled: r.relabelled ?? 0, diagnostics: r.diagnostics, createdAt: row!.created_at };
}

export const listSuggestions = (meId: string) =>
  q(`select s.id, s.task, s.model, s.output, s.dropped, s.status, s.adopted_ref, s.created_at, s.decided_at, a.code model_agent, a.expired_at model_expired_at
       from ai_suggestions s left join ai_models m on m.id = s.model_id left join ir_agents a on a.id = m.agent_id
      where s.profile_id = $1 order by s.created_at desc limit 100`, [meId]);

export async function decideSuggestion(meId: string, userId: string, id: string, status: "dismissed" | "adopted", adoptedRef: string | null) {
  if (status === "adopted" && !adoptedRef) throw new ApiError(422, "adopted_ref_required");
  const r = await q(`update ai_suggestions set status = $3, adopted_ref = $4, decided_at = now() where id = $1 and profile_id = $2 and status = 'unverified' returning id`, [id, meId, status, adoptedRef]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: `ai.suggestion.${status}`, targetType: "ai_suggestion", targetId: id });
}

type ModelRow = { id: string; name: string; digest: string | null; agent_id: string; code: string; expired_at: Date | null; expiry_reason: string | null };
const MODEL_SQL = `select m.id, m.name, m.digest, m.agent_id, a.code, a.expired_at, a.expiry_reason, m.created_at from ai_models m join ir_agents a on a.id = m.agent_id`;
async function currentModel(name: string) {
  return q1<ModelRow>(`${MODEL_SQL} where m.name = $1 order by (a.expired_at is null) desc, m.created_at desc limit 1`, [name]);
}
export const listModels = () => q<ModelRow>(`${MODEL_SQL} order by m.created_at`);

/** Registers a local model as an IROS ai_model agent. Nothing is downloaded or contacted. */
export async function registerModel(meId: string, userId: string, p: { name: string; digest: string | null }) {
  const code = `AI-${createHash("sha256").update(`${p.name}|${p.digest ?? ""}`).digest("hex").slice(0, 10).toUpperCase()}`;
  return tx(async (c) => {
    if ((await c.query(`select 1 from ai_models where name = $1 and coalesce(digest,'') = coalesce($2,'')`, [p.name, p.digest])).rows.length) throw new ApiError(409, "ai_model_registered");
    const a = await c.query<{ id: string }>(`insert into ir_agents (code, label, kind, description, substrate, data_kind, created_by) values ($1,$2,'ai_model',$3,'classical (local inference)','observational',$4) returning id`,
      [code, p.name, `Local model ${p.name}${p.digest ? ` (${p.digest})` : ""}; outputs are unverified suggestions`, meId]);
    const m = await c.query<{ id: string }>(`insert into ai_models (name, digest, agent_id, registered_by) values ($1,$2,$3,$4) returning id`, [p.name, p.digest, a.rows[0].id, meId]);
    await audit({ actorId: userId, orgId: null, action: "ai.model.register", targetType: "ai_model", targetId: m.rows[0].id, detail: { name: p.name, agent: code } }, c);
    return { id: m.rows[0].id, agent: code };
  });
}

/** Expires a model directly (withdrawal, licence end, known defect). Its past suggestions stay readable. */
export async function expireModel(userId: string, id: string, reason: string) {
  const r = await q<{ agent_id: string }>(`update ir_agents set expired_at = now(), expiry_reason = $2 where id = (select agent_id from ai_models where id = $1) and expired_at is null returning id as agent_id`, [id, reason]);
  if (!r.length) throw new ApiError(404, "ai_model_not_found_or_expired");
  await audit({ actorId: userId, orgId: null, action: "ai.model.expire", targetType: "ai_model", targetId: id, detail: { reason } });
}
