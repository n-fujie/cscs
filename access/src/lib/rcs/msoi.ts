import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { canSeeEvidence, canSeeWork } from "./auth";
import type { MsoiAnnotationSchema, MsoiLinkSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * MSOI annotations, following Fujie, "Multiscale Operational-Shape Index" (27 Nov 2026):
 * - §3.1 Each assignment records the inquiry question, the target and its boundary, the basis and the
 *   source of evidence. The label does not establish that the focal operation exists.
 * - §3.2 An absent index is not a failed observation: "no useful label", "unresolved" and "not
 *   applicable" are separate statuses, and a source with no annotation stays admissible.
 * - §3.3 A shared label is not a shared mechanism; nothing here compares or ranks by label.
 * - §3.4 Annotators delimit the target first, choose labels independently, and an adjudicator must
 *   not erase the original records: annotations are append-only and revised by superseding records.
 *   Agreement is computed only between independent annotations of the same question and boundary,
 *   and disagreement about the boundary is reported separately.
 * - §5 A link between annotations is itself a claim with a relation type and four directions kept
 *   apart (time, inference, material influence, authorisation). An untested link is unresolved.
 * - §11.1 The vocabulary can be withdrawn. WITHDRAWAL_CONDITIONS are shown with every annotation view.
 */

export const MSOI_VOCABULARY = "MSOI-2026-11-27";
export const WITHDRAWAL_CONDITIONS = [
  "If ordinary metadata and provenance search answer the same questions with equal accuracy, fewer errors and lower effort, MSOI labels are not needed here.",
  "If a label hides a material distinction needed to predict an intervention, refine or discard it.",
  "If two annotators cannot consistently identify the intended reference target, repair the question or the assignment criteria.",
  "No label may override source evidence. No comparison against an unindexed archive has been run in this build, so no advantage of the eleven-interval vocabulary is claimed.",
];

export type Annotation = {
  id: string; source_kind: string; source_id: string; question: string; target: string; target_boundary: string; vocabulary: string;
  labels: string[]; primary_label: string | null; status: string; basis: string | null; alternatives: string[]; confidence: string | null;
  blind: boolean; annotator_id: string | null; annotator_handle?: string | null; supersedes_id: string | null; created_at: string | Date;
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Pure. Agreement among the current (not superseded), blind annotations of one source, grouped by
 * question. Within a question, annotations with the same boundary are compared; differing boundaries
 * are a separate outcome and are not counted as label disagreement. Reported measures are those MSOI
 * §3.4 proposes: exact set agreement, per-label agreement (Jaccard of label sets), and the frequency of
 * empty and unresolved sets. With fewer than two independent annotators nothing is computed.
 */
export function agreement(all: Annotation[]) {
  const superseded = new Set(all.map((a) => a.supersedes_id).filter(Boolean));
  const current = all.filter((a) => !superseded.has(a.id));
  const byQuestion = new Map<string, Annotation[]>();
  for (const a of current) byQuestion.set(norm(a.question), [...(byQuestion.get(norm(a.question)) ?? []), a]);
  return [...byQuestion.values()].map((anns) => {
    const blind = anns.filter((a) => a.blind);
    // one annotation per annotator: their latest
    const latest = new Map<string, Annotation>();
    for (const a of blind.sort((x, y) => +new Date(x.created_at) - +new Date(y.created_at))) latest.set(a.annotator_id ?? a.id, a);
    const independent = [...latest.values()];
    const boundaries = new Set(independent.map((a) => norm(a.target_boundary) + "|" + norm(a.target)));
    const groups = [...boundaries].map((b) => independent.filter((a) => norm(a.target_boundary) + "|" + norm(a.target) === b));
    const pairs: { exact: boolean; jaccard: number }[] = [];
    for (const g of groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const A = new Set(g[i].status === "assigned" ? g[i].labels : [`status:${g[i].status}`]);
      const B = new Set(g[j].status === "assigned" ? g[j].labels : [`status:${g[j].status}`]);
      const inter = [...A].filter((x) => B.has(x)).length, union = new Set([...A, ...B]).size;
      pairs.push({ exact: inter === union, jaccard: union ? inter / union : 1 });
    }
    return {
      question: anns[0].question,
      annotations: anns.length,
      independentAnnotators: independent.length,
      notBlind: anns.length - blind.length,
      boundaryGroups: groups.length,
      boundaryDisagreement: groups.length > 1,
      comparablePairs: pairs.length,
      exactSetAgreement: pairs.length ? pairs.filter((p) => p.exact).length / pairs.length : null,
      meanJaccard: pairs.length ? pairs.reduce((s, p) => s + p.jaccard, 0) / pairs.length : null,
      noUsefulLabel: independent.filter((a) => a.status === "no_useful_label").length,
      unresolved: independent.filter((a) => a.status === "unresolved").length,
      notApplicable: independent.filter((a) => a.status === "not_applicable").length,
    };
  });
}

/** The work a source belongs to, if the member may see the source. Throws 404 otherwise. */
async function sourceWork(meId: string, kind: string, id: string): Promise<string> {
  const sql: Record<string, string> = {
    work: `select w.id from rcs_works w where w.id = $1 and ${canSeeWork("w", 2)}`,
    evidence: `select w.id from rcs_evidence e join rcs_works w on w.id = e.work_id where e.id = $1 and ${canSeeWork("w", 2)} and ${canSeeEvidence("e", "w", 2)}`,
    attribution: `select w.id from rcs_attributions a join rcs_works w on w.id = a.work_id where a.id = $1 and ${canSeeWork("w", 2)}`,
    relation_claim: `select w.id from rcs_relation_claims r join rcs_works w on w.id = r.from_work where r.id = $1 and ${canSeeWork("w", 2)}`,
  };
  const r = await q1<{ id: string }>(sql[kind], [id, meId]);
  if (!r) throw new ApiError(404, "not_found");
  return r.id;
}

export async function annotate(meId: string, userId: string, a: In<typeof MsoiAnnotationSchema>) {
  await sourceWork(meId, a.sourceKind, a.sourceId);
  const status = a.labels.length ? "assigned" : a.status === "assigned" ? null : a.status;
  if (!status) throw new ApiError(422, "msoi_labels_required");
  if (a.labels.length && a.status !== "assigned") throw new ApiError(422, "msoi_status_conflict");
  if (a.primaryLabel && !a.labels.includes(a.primaryLabel)) throw new ApiError(422, "msoi_primary_not_in_labels");
  if (status === "assigned" && !a.basis) throw new ApiError(422, "msoi_basis_required");
  return tx(async (c) => {
    if (a.blind) {
      const seen = await c.query(`select 1 from rcs_msoi_views where profile_id = $1 and source_kind = $2 and source_id = $3`, [meId, a.sourceKind, a.sourceId]);
      if (seen.rowCount) throw new ApiError(422, "msoi_not_blind");
    }
    if (a.supersedesId) {
      const prev = await c.query<{ annotator_id: string | null }>(`select annotator_id from rcs_msoi_annotations where id = $1 and source_kind = $2 and source_id = $3`, [a.supersedesId, a.sourceKind, a.sourceId]);
      if (!prev.rows[0]) throw new ApiError(404, "not_found");
      // Revising your own annotation is allowed; another annotator's record is never replaced, only answered.
      if (prev.rows[0].annotator_id !== meId) throw new ApiError(403, "msoi_supersede_own_only");
    }
    const r = await c.query<{ id: string }>(
      `insert into rcs_msoi_annotations (source_kind, source_id, question, target, target_boundary, labels, primary_label, status, basis, alternatives, confidence, blind, annotator_id, supersedes_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [a.sourceKind, a.sourceId, a.question, a.target, a.targetBoundary, a.labels, a.primaryLabel, status, a.basis, a.alternatives, a.confidence, a.blind, meId, a.supersedesId]);
    await audit({ actorId: userId, orgId: null, action: "rcs.msoi.annotate", targetType: "rcs_msoi_annotation", targetId: r.rows[0].id }, c);
    return { id: r.rows[0].id, status };
  });
}

/**
 * Annotations on a source. Other annotators' labels are withheld until the member asks to see them
 * (reveal); after that, their own later annotations on this source cannot be marked blind.
 */
export async function annotationsFor(meId: string, kind: string, id: string, reveal: boolean) {
  await sourceWork(meId, kind, id);
  if (reveal) await q(`insert into rcs_msoi_views (profile_id, source_kind, source_id) values ($1,$2,$3) on conflict do nothing`, [meId, kind, id]);
  const seen = reveal || !!(await q1(`select 1 from rcs_msoi_views where profile_id = $1 and source_kind = $2 and source_id = $3`, [meId, kind, id]));
  const all = await q<Annotation>(
    `select a.*, p.handle annotator_handle from rcs_msoi_annotations a left join rcs_profiles p on p.id = a.annotator_id where a.source_kind = $1 and a.source_id = $2 order by a.created_at`, [kind, id]);
  const links = all.length ? await q(`select l.*, p.handle created_by_handle from rcs_msoi_links l left join rcs_profiles p on p.id = l.created_by where l.from_id = any($1) or l.to_id = any($1) order by l.created_at`, [all.map((a) => a.id)]) : [];
  const visible = all.map((a) => (seen || a.annotator_id === meId ? a : { ...a, labels: [], primary_label: null, basis: null, alternatives: [], withheld: true }));
  return { vocabulary: MSOI_VOCABULARY, revealed: seen, annotations: visible, agreement: seen ? agreement(all) : null, links, withdrawalConditions: WITHDRAWAL_CONDITIONS };
}

export async function linkAnnotations(meId: string, userId: string, l: In<typeof MsoiLinkSchema>) {
  const ends = await q<{ id: string; source_kind: string; source_id: string }>(`select id, source_kind, source_id from rcs_msoi_annotations where id = any($1)`, [[l.fromId, l.toId]]);
  if (ends.length !== 2) throw new ApiError(404, "not_found");
  for (const e of ends) await sourceWork(meId, e.source_kind, e.source_id);
  if ((l.status === "supported" || l.status === "contradicted") && (!l.testDescription || !l.detectionLimit)) throw new ApiError(422, "msoi_link_test_required");
  const r = await q<{ id: string }>(
    `insert into rcs_msoi_links (from_id, to_id, relation, temporal_order, inference_direction, material_influence, authorization_direction, status, test_description, detection_limit, evidence, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [l.fromId, l.toId, l.relation, l.temporalOrder, l.inferenceDirection, l.materialInfluence, l.authorizationDirection, l.status, l.testDescription, l.detectionLimit, l.evidence, meId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.msoi.link", targetType: "rcs_msoi_link", targetId: r[0].id });
  return r[0];
}
