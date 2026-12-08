import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { CaseCreateSchema, CasePatchSchema, DeadlineSchema, Stage } from "@/lib/validation";
import { CLOCK_OF, type DeadlineKind } from "@/lib/clocks";
import { modeAllows } from "@/lib/mode";

export type CaseRow = {
  id: string;
  org_id: string;
  ref_code: string;
  data_kind: "real" | "synthetic";
  status: "open" | "housed" | "closed";
  screening_body: string | null;
  applied_on: string | null;
  refused_on: string | null;
  refusal_reason: string | null;
  reason_status: string;
  documents_requested: string | null;
  re_review: string;
  appeal_type: string | null;
  correction_status: string;
  evidence_submitted_at: string | null;
  reason_acknowledged_at: string | null;
  decision_revised_at: string | null;
  remedy_executed_at: string | null;
  material_access_restored_at: string | null;
  moved_in_on: string | null;
  retained_30: string;
  retained_90: string;
  version: number;
  created_at: string;
  updated_at: string;
};

const COLS = `id, org_id, ref_code, data_kind, status, screening_body,
  to_char(applied_on,'YYYY-MM-DD') applied_on, to_char(refused_on,'YYYY-MM-DD') refused_on,
  refusal_reason, reason_status, documents_requested, re_review, appeal_type, correction_status,
  evidence_submitted_at, reason_acknowledged_at, decision_revised_at, remedy_executed_at, material_access_restored_at,
  to_char(moved_in_on,'YYYY-MM-DD') moved_in_on, retained_30, retained_90, version, created_at, updated_at`;

export async function listCases(orgId: string): Promise<CaseRow[]> {
  return q<CaseRow>(`select ${COLS} from cases where org_id = $1 order by updated_at desc limit 500`, [orgId]);
}

export async function getCase(orgId: string, id: string): Promise<CaseRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return q1<CaseRow>(`select ${COLS} from cases where org_id = $1 and id = $2`, [orgId, id]);
}

async function mustGet(orgId: string, id: string): Promise<CaseRow> {
  const c = await getCase(orgId, id);
  if (!c) throw new ApiError(404, "not_found");
  return c;
}

export async function createCase(orgId: string, userId: string, input: z.infer<typeof CaseCreateSchema>): Promise<CaseRow> {
  // Public Synthetic Demo: housing-screening records are not accepted (Phase 10 §8).
  if (!modeAllows().housingIntake) throw new ApiError(403, "mode_refuses_housing_intake");
  return tx(async (c) => {
    const { rows } = await c.query<CaseRow>(
      `insert into cases (org_id, ref_code, screening_body, applied_on, refused_on, reason_status, refusal_reason,
                          documents_requested, re_review, appeal_type, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning ${COLS}`,
      [orgId, input.refCode, input.screeningBody, input.appliedOn, input.refusedOn, input.reasonStatus, input.refusalReason,
        input.documentsRequested, input.reReview, input.appealType ?? null, userId],
    );
    await c.query(`insert into case_events (case_id, org_id, kind, actor_user_id) values ($1,$2,'created',$3)`, [rows[0].id, orgId, userId]);
    await audit({ actorId: userId, orgId, action: "case.create", targetType: "case", targetId: rows[0].id }, c);
    return rows[0];
  });
}

const PATCH_MAP: Record<string, string> = {
  status: "status",
  screeningBody: "screening_body",
  reasonStatus: "reason_status",
  refusalReason: "refusal_reason",
  documentsRequested: "documents_requested",
  reReview: "re_review",
  appealType: "appeal_type",
  correctionStatus: "correction_status",
  movedInOn: "moved_in_on",
  retained30: "retained_30",
  retained90: "retained_90",
};

/** Optimistic concurrency: the caller must send the version it read; a stale version is a 409. */
export async function patchCase(orgId: string, userId: string, id: string, input: z.infer<typeof CasePatchSchema>): Promise<CaseRow> {
  const sets: string[] = [];
  const params: unknown[] = [orgId, id, input.version];
  for (const [key, col] of Object.entries(PATCH_MAP)) {
    const v = (input as Record<string, unknown>)[key];
    if (v !== undefined) {
      params.push(v);
      sets.push(`${col} = $${params.length}`);
    }
  }
  if (!sets.length) return mustGet(orgId, id);
  return tx(async (c) => {
    const { rows } = await c.query<CaseRow>(
      `update cases set ${sets.join(", ")}, version = version + 1, updated_at = now()
        where org_id = $1 and id = $2 and version = $3 returning ${COLS}`,
      params,
    );
    if (!rows[0]) {
      const exists = await c.query(`select 1 from cases where org_id = $1 and id = $2`, [orgId, id]);
      throw exists.rowCount ? new ApiError(409, "version_conflict") : new ApiError(404, "not_found");
    }
    const changed = Object.keys(input).filter((k) => k !== "version");
    await c.query(`insert into case_events (case_id, org_id, kind, note, actor_user_id) values ($1,$2,'updated',$3,$4)`, [id, orgId, changed.join(", "), userId]);
    await audit({ actorId: userId, orgId, action: "case.update", targetType: "case", targetId: id, detail: { fields: changed } }, c);
    return rows[0];
  });
}

/** AI Legal Logic stages are recorded independently; restoring material access needs a move-in date. */
export async function setStage(orgId: string, userId: string, id: string, version: number, stage: Stage, done: boolean): Promise<CaseRow> {
  return tx(async (c) => {
    const { rows } = await c.query<CaseRow>(
      `update cases set ${stage} = ${done ? "now()" : "null"}, version = version + 1, updated_at = now()
        where org_id = $1 and id = $2 and version = $3 returning ${COLS}`,
      [orgId, id, version],
    );
    if (!rows[0]) {
      const exists = await c.query<{ moved_in_on: string | null }>(`select moved_in_on from cases where org_id = $1 and id = $2`, [orgId, id]);
      throw exists.rowCount ? new ApiError(409, "version_conflict") : new ApiError(404, "not_found");
    }
    await c.query(`insert into case_events (case_id, org_id, kind, note, actor_user_id) values ($1,$2,$3,$4,$5)`, [id, orgId, done ? "stage" : "stage_undo", stage, userId]);
    await audit({ actorId: userId, orgId, action: done ? "case.stage" : "case.stage_undo", targetType: "case", targetId: id, detail: { stage } }, c);
    return rows[0];
  });
}

export async function deleteCase(orgId: string, userId: string, id: string): Promise<void> {
  await tx(async (c) => {
    const r = await c.query(`delete from cases where org_id = $1 and id = $2`, [orgId, id]);
    if (!r.rowCount) throw new ApiError(404, "not_found");
    await audit({ actorId: userId, orgId, action: "case.delete", targetType: "case", targetId: id }, c);
  });
}

export type DeadlineRow = { id: string; case_id: string; kind: DeadlineKind; clock: string; due_on: string; outcome: string; resolved_on: string | null; note: string | null };

export async function listDeadlines(orgId: string, caseId?: string): Promise<DeadlineRow[]> {
  return q<DeadlineRow>(
    `select id, case_id, kind, clock, to_char(due_on,'YYYY-MM-DD') due_on, outcome, to_char(resolved_on,'YYYY-MM-DD') resolved_on, note
       from case_deadlines where org_id = $1 and ($2::uuid is null or case_id = $2) order by due_on`,
    [orgId, caseId ?? null],
  );
}

export async function addDeadline(orgId: string, userId: string, caseId: string, input: z.infer<typeof DeadlineSchema>): Promise<DeadlineRow> {
  await mustGet(orgId, caseId);
  const row = await q1<DeadlineRow>(
    `insert into case_deadlines (case_id, org_id, kind, clock, due_on, note) values ($1,$2,$3,$4,$5,$6)
     returning id, case_id, kind, clock, to_char(due_on,'YYYY-MM-DD') due_on, outcome, null::text resolved_on, note`,
    [caseId, orgId, input.kind, CLOCK_OF[input.kind], input.dueOn, input.note],
  );
  await audit({ actorId: userId, orgId, action: "deadline.create", targetType: "case", targetId: caseId, detail: { kind: input.kind } });
  return row!;
}

export async function setDeadlineOutcome(orgId: string, userId: string, deadlineId: string, outcome: "pending" | "met" | "missed"): Promise<void> {
  const r = await q(
    `update case_deadlines set outcome = $3, resolved_on = case when $3 = 'pending' then null else current_date end
      where org_id = $1 and id = $2 returning id`,
    [orgId, deadlineId, outcome],
  );
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId, action: "deadline.outcome", targetType: "deadline", targetId: deadlineId, detail: { outcome } });
}

export type EventRow = { id: number; at: string; kind: string; note: string | null; actor: string | null };
export async function listEvents(orgId: string, caseId: string): Promise<EventRow[]> {
  return q<EventRow>(
    `select e.id, e.at, e.kind, e.note, u.display_name actor from case_events e left join users u on u.id = e.actor_user_id
      where e.org_id = $1 and e.case_id = $2 order by e.at desc limit 200`,
    [orgId, caseId],
  );
}

export type HoldRow = { id: string; case_id: string; property_label: string; hold_until: string; status: string; requested_by: string | null; requested_by_name: string | null; decided_at: string | null };

export async function listHolds(orgId: string, caseId?: string): Promise<HoldRow[]> {
  return q<HoldRow>(
    `select h.id, h.case_id, h.property_label, to_char(h.hold_until,'YYYY-MM-DD') hold_until, h.status, h.requested_by, u.display_name requested_by_name, h.decided_at
       from property_holds h left join users u on u.id = h.requested_by
      where h.org_id = $1 and ($2::uuid is null or h.case_id = $2) order by h.requested_at desc`,
    [orgId, caseId ?? null],
  );
}

export async function requestHold(orgId: string, userId: string, caseId: string, propertyLabel: string, holdUntil: string): Promise<HoldRow> {
  await mustGet(orgId, caseId);
  const row = await q1<HoldRow>(
    `insert into property_holds (case_id, org_id, property_label, hold_until, requested_by) values ($1,$2,$3,$4,$5)
     returning id, case_id, property_label, to_char(hold_until,'YYYY-MM-DD') hold_until, status, requested_by, null::text requested_by_name, decided_at`,
    [caseId, orgId, propertyLabel, holdUntil, userId],
  );
  await audit({ actorId: userId, orgId, action: "hold.request", targetType: "hold", targetId: row!.id });
  return row!;
}

export async function decideHold(orgId: string, userId: string, holdId: string, decision: "approved" | "rejected" | "released"): Promise<void> {
  await tx(async (c) => {
    const { rows } = await c.query<{ status: string; requested_by: string | null }>(
      `select status, requested_by from property_holds where org_id = $1 and id = $2 for update`,
      [orgId, holdId],
    );
    const h = rows[0];
    if (!h) throw new ApiError(404, "not_found");
    if (h.requested_by === userId && decision !== "released") throw new ApiError(403, "self_approval");
    const allowed = decision === "released" ? h.status === "approved" : h.status === "requested";
    if (!allowed) throw new ApiError(409, "invalid_transition", `cannot ${decision} a hold that is ${h.status}`);
    if (decision === "released") {
      // Releasing keeps the original approver on record.
      await c.query(`update property_holds set status = 'released' where org_id = $1 and id = $2`, [orgId, holdId]);
    } else {
      await c.query(`update property_holds set status = $3, decided_by = $4, decided_at = now() where org_id = $1 and id = $2`, [orgId, holdId, decision, userId]);
    }
    await audit({ actorId: userId, orgId, action: `hold.${decision}`, targetType: "hold", targetId: holdId }, c);
  });
}
