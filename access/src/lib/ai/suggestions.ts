import "server-only";
import { createHash } from "node:crypto";
import { q, q1 } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { runAssist, type AssistInput } from "./local";

/** Runs a task on the local model and keeps the result as an unverified suggestion of this member's. */
export async function assist(meId: string, userId: string, input: AssistInput, fetchImpl?: typeof fetch) {
  const r = await runAssist(input, fetchImpl);
  if (r.status === "unavailable") throw new ApiError(503, "ai_unavailable", undefined, { reason: r.reason });
  if (r.status === "failed") throw new ApiError(502, "ai_failed", undefined, { reason: r.reason });
  const sha = createHash("sha256").update(JSON.stringify([input.text, input.textB ?? "", input.items ?? []])).digest("hex");
  // The material itself is not stored: only its hash, the task and the grounded output.
  const row = await q1<{ id: string; created_at: string }>(
    `insert into ai_suggestions (profile_id, task, model, input_sha256, output, dropped) values ($1,$2,$3,$4,$5,$6) returning id, created_at`,
    [meId, input.task, r.model, sha, JSON.stringify(r.output), r.dropped]);
  await audit({ actorId: userId, orgId: null, action: "ai.suggestion.created", targetType: "ai_suggestion", targetId: row!.id, detail: { task: input.task, model: r.model } });
  return { id: row!.id, status: "unverified" as const, task: input.task, model: r.model, output: r.output, dropped: r.dropped, createdAt: row!.created_at };
}

export const listSuggestions = (meId: string) =>
  q(`select id, task, model, output, dropped, status, adopted_ref, created_at, decided_at from ai_suggestions where profile_id = $1 order by created_at desc limit 100`, [meId]);

export async function decideSuggestion(meId: string, userId: string, id: string, status: "dismissed" | "adopted", adoptedRef: string | null) {
  if (status === "adopted" && !adoptedRef) throw new ApiError(422, "adopted_ref_required");
  const r = await q(`update ai_suggestions set status = $3, adopted_ref = $4, decided_at = now() where id = $1 and profile_id = $2 and status = 'unverified' returning id`, [id, meId, status, adoptedRef]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: `ai.suggestion.${status}`, targetType: "ai_suggestion", targetId: id });
}
