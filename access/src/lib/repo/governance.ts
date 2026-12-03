import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { GovernanceItemSchema, GovernanceStepSchema, MhegItemSchema } from "@/lib/validation";

export type GovItem = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  data_kind: string;
  created_at: string;
  steps: { id: number; stage: string; note: string | null; actor_label: string | null; at: string }[];
};

/** Accepted (a decision was recorded) and implemented (enforcement recorded) are separate facts. */
export function governanceState(stages: string[]): { accepted: boolean; implemented: boolean } {
  return { accepted: stages.includes("decision"), implemented: stages.includes("enforcement") };
}

export async function listItems(orgId: string): Promise<GovItem[]> {
  return q<GovItem>(
    `select i.id, i.title, i.description, i.category, i.data_kind, i.created_at,
            coalesce(json_agg(json_build_object('id', s.id, 'stage', s.stage, 'note', s.note, 'actor_label', s.actor_label, 'at', s.at) order by s.at)
                     filter (where s.id is not null), '[]') steps
       from governance_items i left join governance_steps s on s.item_id = i.id and s.org_id = i.org_id
      where i.org_id = $1 group by i.id order by i.created_at desc`,
    [orgId],
  );
}

export async function createItem(orgId: string, userId: string, it: z.infer<typeof GovernanceItemSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into governance_items (org_id, title, description, category, created_by) values ($1,$2,$3,$4,$5) returning id`,
      [orgId, it.title, it.description, it.category, userId],
    );
    await c.query(`insert into governance_steps (item_id, org_id, stage, created_by) values ($1,$2,'proposal',$3)`, [rows[0].id, orgId, userId]);
    await audit({ actorId: userId, orgId, action: "governance.create", targetType: "governance", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function addStep(orgId: string, userId: string, itemId: string, s: z.infer<typeof GovernanceStepSchema>) {
  const item = await q1(`select 1 from governance_items where org_id = $1 and id = $2`, [orgId, itemId]);
  if (!item) throw new ApiError(404, "not_found");
  if (s.stage === "enforcement") {
    const decided = await q1(`select 1 from governance_steps where org_id = $1 and item_id = $2 and stage = 'decision'`, [orgId, itemId]);
    if (!decided) throw new ApiError(422, "enforcement_needs_decision");
  }
  await q(`insert into governance_steps (item_id, org_id, stage, note, actor_label, created_by) values ($1,$2,$3,$4,$5,$6)`, [itemId, orgId, s.stage, s.note, s.actorLabel, userId]);
  await audit({ actorId: userId, orgId, action: "governance.step", targetType: "governance", targetId: itemId, detail: { stage: s.stage } });
}

export type MhegAssessment = {
  id: string;
  subject: string;
  case_id: string | null;
  created_at: string;
  items: { condition_no: number; basis: string; status: string; note: string | null }[];
};

export async function listAssessments(orgId: string): Promise<MhegAssessment[]> {
  return q<MhegAssessment>(
    `select a.id, a.subject, a.case_id, a.created_at,
            json_agg(json_build_object('condition_no', i.condition_no, 'basis', i.basis, 'status', i.status, 'note', i.note) order by i.condition_no) items
       from mheg_assessments a join mheg_items i on i.assessment_id = a.id
      where a.org_id = $1 group by a.id order by a.created_at desc`,
    [orgId],
  );
}

export async function createAssessment(orgId: string, userId: string, subject: string, caseId: string | null) {
  return tx(async (c) => {
    if (caseId) {
      const ok = await c.query(`select 1 from cases where org_id = $1 and id = $2`, [orgId, caseId]);
      if (!ok.rowCount) throw new ApiError(404, "case_not_found");
    }
    const { rows } = await c.query<{ id: string }>(
      `insert into mheg_assessments (org_id, case_id, subject, created_by) values ($1,$2,$3,$4) returning id`,
      [orgId, caseId, subject, userId],
    );
    await c.query(
      `insert into mheg_items (assessment_id, org_id, condition_no) select $1, $2, n from generate_series(1,12) n`,
      [rows[0].id, orgId],
    );
    await audit({ actorId: userId, orgId, action: "mheg.create", targetType: "mheg", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function updateAssessmentItem(orgId: string, userId: string, assessmentId: string, it: z.infer<typeof MhegItemSchema>) {
  const r = await q(
    `update mheg_items set basis = $4, status = $5, note = $6 where org_id = $1 and assessment_id = $2 and condition_no = $3 returning 1`,
    [orgId, assessmentId, it.conditionNo, it.basis, it.status, it.note],
  );
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId, action: "mheg.item", targetType: "mheg", targetId: assessmentId, detail: { conditionNo: it.conditionNo, status: it.status } });
}
