import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { GovernanceItemSchema, GovernanceStepSchema, MhegClosingSchema, MhegCreateSchema, MhegDeterminationSchema, MhegItemSchema } from "@/lib/validation";
import { floorVerdict, type FloorVerdict, type MhegFinding } from "@/lib/mheg";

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

export type MhegFindingRow = {
  condition_no: number; basis: string; status: string; criterion: string | null; responsible: string | null;
  evidence: string | null; evidence_challenge: string | null; next_review: string | null; note: string | null; recorded_at: string;
};
export type MhegAssessment = {
  id: string;
  subject: string;
  case_id: string | null;
  created_at: string;
  decision_kind: string; treatment: string | null; decision_date: string | null; opportunity: string | null;
  jurisdiction: string | null; authority: string | null; high_impact: boolean | null; high_impact_reason: string | null;
  access_answer: string | null; access_answered_on: string | null; rule_answer: string | null; rule_answered_on: string | null;
  next_answer: string | null; next_answered_on: string | null;
  items: (Omit<MhegFindingRow, "recorded_at">)[];
  history: MhegFindingRow[];
  verdict: FloorVerdict;
};

export async function listAssessments(orgId: string): Promise<MhegAssessment[]> {
  const rows = await q<Omit<MhegAssessment, "verdict">>(
    `select a.id, a.subject, a.case_id, a.created_at, a.decision_kind, a.treatment, a.decision_date::text decision_date, a.opportunity,
            a.jurisdiction, a.authority, a.high_impact, a.high_impact_reason,
            a.access_answer, a.access_answered_on::text access_answered_on, a.rule_answer, a.rule_answered_on::text rule_answered_on,
            a.next_answer, a.next_answered_on::text next_answered_on,
            (select json_agg(json_build_object('condition_no', i.condition_no, 'basis', i.basis, 'status', i.status, 'criterion', i.criterion,
                    'responsible', i.responsible, 'evidence', i.evidence, 'evidence_challenge', i.evidence_challenge,
                    'next_review', i.next_review, 'note', i.note) order by i.condition_no) from mheg_items i where i.assessment_id = a.id) items,
            coalesce((select json_agg(json_build_object('condition_no', f.condition_no, 'basis', f.basis, 'status', f.status, 'criterion', f.criterion,
                    'responsible', f.responsible, 'evidence', f.evidence, 'evidence_challenge', f.evidence_challenge,
                    'next_review', f.next_review, 'note', f.note, 'recorded_at', f.recorded_at) order by f.recorded_at, f.id)
                from mheg_findings f where f.assessment_id = a.id), '[]'::json) history
       from mheg_assessments a
      where a.org_id = $1 order by a.created_at desc`,
    [orgId],
  );
  return rows.map((r) => ({ ...r, verdict: floorVerdict(r.high_impact, r.items.map((i) => i.status as MhegFinding)) }));
}

export async function createAssessment(orgId: string, userId: string, b: z.infer<typeof MhegCreateSchema>) {
  return tx(async (c) => {
    if (b.caseId) {
      const ok = await c.query(`select 1 from cases where org_id = $1 and id = $2`, [orgId, b.caseId]);
      if (!ok.rowCount) throw new ApiError(404, "case_not_found");
    }
    const { rows } = await c.query<{ id: string }>(
      `insert into mheg_assessments (org_id, case_id, subject, created_by, decision_kind, treatment, decision_date, opportunity, jurisdiction, authority)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [orgId, b.caseId ?? null, b.subject, userId, b.decisionKind, b.treatment, b.decisionDate, b.opportunity, b.jurisdiction, b.authority],
    );
    await c.query(
      `insert into mheg_items (assessment_id, org_id, condition_no) select $1, $2, n from generate_series(1,12) n`,
      [rows[0].id, orgId],
    );
    await audit({ actorId: userId, orgId, action: "mheg.create", targetType: "mheg", targetId: rows[0].id, detail: { decisionKind: b.decisionKind } }, c);
    return rows[0];
  });
}

/** Schedule C: determine whether the high-impact condition is met, with reasons. */
export async function determineHighImpact(orgId: string, userId: string, assessmentId: string, d: z.infer<typeof MhegDeterminationSchema>) {
  const r = await q(`update mheg_assessments set high_impact = $3, high_impact_reason = $4 where org_id = $1 and id = $2 returning 1`, [orgId, assessmentId, d.highImpact, d.reason]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId, action: "mheg.determination", targetType: "mheg", targetId: assessmentId, detail: { highImpact: d.highImpact } });
}

/**
 * Records a finding for one guarantee. Only for a treatment determined to be high-impact. Every finding is
 * appended to mheg_findings; mheg_items shows the latest. A later repair gets its own date and evidence and
 * never overwrites the earlier finding.
 */
export async function updateAssessmentItem(orgId: string, userId: string, assessmentId: string, it: z.infer<typeof MhegItemSchema>) {
  return tx(async (c) => {
    const a = (await c.query<{ high_impact: boolean | null }>(`select high_impact from mheg_assessments where org_id = $1 and id = $2 for update`, [orgId, assessmentId])).rows[0];
    if (!a) throw new ApiError(404, "not_found");
    if (a.high_impact === null) throw new ApiError(409, "determine_high_impact_first", "Determine whether the treatment is high-impact before assessing the guarantees.");
    if (!a.high_impact) throw new ApiError(409, "not_high_impact", "The twelve guarantees are assessed only for a high-impact treatment.");
    const vals = [orgId, assessmentId, it.conditionNo, it.basis, it.status, it.criterion, it.responsible, it.evidence, it.evidenceChallenge, it.nextReview, it.note];
    await c.query(
      `update mheg_items set basis = $4, status = $5, criterion = $6, responsible = $7, evidence = $8, evidence_challenge = $9, next_review = $10, note = $11
        where org_id = $1 and assessment_id = $2 and condition_no = $3`, vals);
    await c.query(
      `insert into mheg_findings (org_id, assessment_id, condition_no, basis, status, criterion, responsible, evidence, evidence_challenge, next_review, note, recorded_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [...vals, userId]);
    await audit({ actorId: userId, orgId, action: "mheg.item", targetType: "mheg", targetId: assessmentId, detail: { conditionNo: it.conditionNo, status: it.status } }, c);
  });
}

/** Schedule C: the three dated closing answers. An answer, once given, is not replaced. */
export async function closeQuestion(orgId: string, userId: string, assessmentId: string, b: z.infer<typeof MhegClosingSchema>) {
  const col = ({ access: "access", rule: "rule", next: "next" } as const)[b.question];
  const r = await q(
    `update mheg_assessments set ${col}_answer = $3, ${col}_answered_on = $4 where org_id = $1 and id = $2 and ${col}_answer is null returning 1`,
    [orgId, assessmentId, b.answer, b.answeredOn]);
  if (!r.length) {
    const exists = await q1(`select 1 from mheg_assessments where org_id = $1 and id = $2`, [orgId, assessmentId]);
    throw exists ? new ApiError(409, "already_answered") : new ApiError(404, "not_found");
  }
  await audit({ actorId: userId, orgId, action: "mheg.closing", targetType: "mheg", targetId: assessmentId, detail: { question: b.question } });
}
