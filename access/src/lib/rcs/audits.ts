import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "./ledger";
import { currentParams, linkIssues } from "./links";
import { fromSnapshot } from "./params";
import type { AuditItemSchema, AuditSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Research Utilization Audit (Phase 2). Was a researcher's work used, appropriated, its contributors
 * made invisible, or the researcher excluded?
 *
 * - A claim is private: only the claimant sees a draft. Reviewers see it once review starts, and a
 *   member respondent is notified and can answer. Nobody else sees anything until findings are
 *   published, which needs the claimant's consent, enough independent reviewers, the respondent's
 *   chance to answer and no open objection.
 * - Findings are per aspect (similarity, actual access, actual use, attribution, return, ...) with an
 *   evidence level (A documented, B structural inference, C withheld). There is no field for a verdict
 *   of misconduct, and nothing is generated automatically: every finding is a named reviewer's record.
 * - A non-member respondent cannot answer inside CSCS, so their identity is never shown in a
 *   published audit.
 */

type AuditRow = {
  id: string; claimant_id: string | null; claimant_handle: string | null; work_id: string | null; work_title: string | null; concern: string;
  respondent_profile_id: string | null; respondent_handle: string | null; respondent_entity_id: string | null; respondent_entity: string | null; respondent_label: string | null;
  summary: string; ghost_conditions: string[]; status: string; review_started_at: Date | null; respondent_deadline: Date | null;
  claimant_consents_publication: boolean; params_snapshot: unknown; created_at: Date;
};

const AUDIT_SELECT = `select a.*, cp.handle claimant_handle, w.title work_title, rp.handle respondent_handle, e.name respondent_entity
  from rcs_audits a left join rcs_profiles cp on cp.id = a.claimant_id left join rcs_works w on w.id = a.work_id
  left join rcs_profiles rp on rp.id = a.respondent_profile_id left join rcs_entities e on e.id = a.respondent_entity_id`;

/** SQL: may profile $n see audit alias a? */
const canSeeAudit = (n: number) => `(a.claimant_id = $${n}
  or (a.status <> 'draft' and a.respondent_profile_id = $${n})
  or (a.status <> 'draft' and exists (select 1 from rcs_audit_reviewers r where r.audit_id = a.id and r.reviewer_id = $${n}))
  or a.status = 'published')`;

export type Role = "claimant" | "respondent" | "reviewer" | "member";
function roleOf(a: AuditRow, meId: string, reviewer: boolean): Role {
  if (a.claimant_id === meId) return "claimant";
  if (a.respondent_profile_id === meId) return "respondent";
  return reviewer ? "reviewer" : "member";
}

export async function createAudit(meId: string, userId: string, a: In<typeof AuditSchema>) {
  if (a.workId) {
    const ok = await q1(`select 1 from rcs_works w where w.id = $1 and (w.owner_id = $2 or exists (select 1 from rcs_contributions c where c.work_id = w.id and c.contributor_profile_id = $2 and c.status = 'confirmed'))`, [a.workId, meId]);
    if (!ok) throw new ApiError(403, "own_work_only");
  }
  let respondent: string | null = null;
  if (a.respondentHandle) {
    const p = await q1<{ id: string }>(`select id from rcs_profiles where handle = $1 and deleted_at is null`, [a.respondentHandle]);
    if (!p) throw new ApiError(404, "respondent_not_found");
    if (p.id === meId) throw new ApiError(422, "self_respondent");
    respondent = p.id;
  }
  const { 0: row } = await q<{ id: string }>(
    `insert into rcs_audits (claimant_id, work_id, concern, respondent_profile_id, respondent_entity_id, respondent_label, summary, ghost_conditions)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [meId, a.workId, a.concern, respondent, a.respondentEntityId, a.respondentLabel, a.summary, a.ghostConditions]);
  await audit({ actorId: userId, orgId: null, action: "rcs.audit.create", targetType: "rcs_audit", targetId: row.id });
  return row;
}

export async function listAudits(meId: string) {
  return q<AuditRow>(`${AUDIT_SELECT} where ${canSeeAudit(1)} order by a.created_at desc limit 200`, [meId]);
}

/** Pure: per aspect, do the counted reviewers' latest findings agree, and are there enough of them? */
export function aspectSummary(findings: { aspect: string; reviewer: string; status: string; level: string; at: Date | string }[], counted: Set<string>, minReviewers: number) {
  const out: Record<string, { agreed: string | null; reviewers: number; statuses: Record<string, number>; levels: string[] }> = {};
  const latest = new Map<string, (typeof findings)[number]>();
  for (const f of [...findings].sort((x, y) => new Date(x.at).getTime() - new Date(y.at).getTime())) if (counted.has(f.reviewer)) latest.set(`${f.aspect}|${f.reviewer}`, f);
  for (const f of latest.values()) {
    const s = (out[f.aspect] ??= { agreed: null, reviewers: 0, statuses: {}, levels: [] });
    s.reviewers++;
    s.statuses[f.status] = (s.statuses[f.status] ?? 0) + 1;
    s.levels.push(f.level);
  }
  for (const s of Object.values(out)) {
    const kinds = Object.keys(s.statuses);
    s.agreed = kinds.length === 1 && s.reviewers >= minReviewers ? kinds[0] : null;
  }
  return out;
}

export async function auditDetail(meId: string, id: string) {
  const a = await q1<AuditRow>(`${AUDIT_SELECT} where a.id = $2 and ${canSeeAudit(1)}`, [meId, id]);
  if (!a) throw new ApiError(404, "not_found"); // same answer whether it does not exist or is private
  const reviewers = await q<{ reviewer_id: string; handle: string | null; affiliation: string | null; coi_declared: boolean; coi_statement: string | null; independent: boolean; independence_issues: string[]; status: string; joined_at: Date }>(
    `select r.reviewer_id, p.handle, p.affiliation, r.coi_declared, r.coi_statement, r.independent, r.independence_issues, r.status, r.joined_at
       from rcs_audit_reviewers r join rcs_profiles p on p.id = r.reviewer_id where r.audit_id = $1 order by r.joined_at`, [id]);
  const isReviewer = reviewers.some((r) => r.reviewer_id === meId);
  const role = roleOf(a, meId, isReviewer);
  const items = await q<{ id: string; author_id: string | null; author_handle: string | null; kind: string; aspect: string | null; finding_status: string | null; evidence_level: string | null; body: string; responds_to: string | null; created_at: Date }>(
    `select i.id, i.author_id, p.handle author_handle, i.kind, i.aspect, i.finding_status, i.evidence_level, i.body, i.responds_to, i.created_at
       from rcs_audit_items i left join rcs_profiles p on p.id = i.author_id where i.audit_id = $1 order by i.created_at`, [id]);
  const params = fromSnapshot(a.params_snapshot);
  const counted = new Set(reviewers.filter((r) => r.independent && r.status === "active").map((r) => r.reviewer_id));
  const findings = items.filter((i) => i.kind === "finding").map((i) => ({ aspect: i.aspect!, reviewer: i.author_id ?? "", status: i.finding_status!, level: i.evidence_level!, at: i.created_at }));
  const aspects = aspectSummary(findings, counted, params.auditMinReviewers);
  const nonMemberRespondent = !a.respondent_profile_id && !!(a.respondent_entity_id || a.respondent_label);
  if (role === "member") {
    // Published view for other members: aspect findings and replies only. Evidence bodies stay with the parties.
    return {
      audit: { ...a, claimant_id: null, respondent_profile_id: null, respondent_entity: nonMemberRespondent ? null : a.respondent_entity, respondent_label: nonMemberRespondent ? null : a.respondent_label,
        respondentNote: nonMemberRespondent ? "The respondent is not a member and could not answer inside CSCS; their identity is not shown." : null },
      role, reviewers: reviewers.map((r) => ({ ...r, coi_statement: null })), items: items.filter((i) => ["finding", "response", "objection", "objection_decision"].includes(i.kind)), aspects,
      publication: null,
    };
  }
  return { audit: a, role, reviewers, items, aspects, publication: publicationChecks(a, reviewers, items, params.auditMinReviewers) };
}

/** Pure-ish: every condition that must hold before findings are visible to other members. */
export function publicationChecks(a: Pick<AuditRow, "status" | "claimant_consents_publication" | "respondent_profile_id" | "respondent_deadline">,
  reviewers: { reviewer_id: string; independent: boolean; status: string; affiliation: string | null }[],
  items: { id: string; kind: string; author_id: string | null; responds_to: string | null }[], minReviewers: number, now = new Date()) {
  const counted = reviewers.filter((r) => r.independent && r.status === "active");
  const withFindings = counted.filter((r) => items.some((i) => i.kind === "finding" && i.author_id === r.reviewer_id));
  const groups = new Set(withFindings.map((r) => r.affiliation?.trim().toLowerCase() || `p:${r.reviewer_id}`)).size;
  const objections = items.filter((i) => i.kind === "objection");
  const open = objections.filter((o) => !items.some((d) => d.kind === "objection_decision" && d.responds_to === o.id));
  const respondentHeard = !a.respondent_profile_id || items.some((i) => i.author_id === a.respondent_profile_id) || (!!a.respondent_deadline && new Date(a.respondent_deadline) <= now);
  return [
    { check: "findings_recorded", passed: a.status === "findings_recorded" || a.status === "published", detail: a.status },
    { check: "claimant_consent", passed: a.claimant_consents_publication, detail: "the claimant agreed to publication" },
    { check: "independent_reviewers", passed: withFindings.length >= minReviewers && groups >= 2, detail: `${withFindings.length} independent reviewer(s) with findings from ${groups} group(s); needs ${minReviewers} from 2` },
    { check: "respondent_heard", passed: respondentHeard, detail: a.respondent_profile_id ? "respondent answered or the response period ended" : "no member respondent" },
    { check: "no_open_objections", passed: open.length === 0, detail: `${open.length} objection(s) without a decision` },
  ];
}

export async function actOnAudit(meId: string, userId: string, id: string, action: "start_review" | "withdraw" | "consent_publication" | "publish" | "close") {
  return tx(async (c) => {
    const { rows } = await c.query<AuditRow>(`select a.* from rcs_audits a where a.id = $1 for update`, [id]);
    const a = rows[0];
    const reviewers = a ? (await c.query<{ reviewer_id: string; independent: boolean; status: string; affiliation: string | null }>(
      `select r.reviewer_id, r.independent, r.status, p.affiliation from rcs_audit_reviewers r join rcs_profiles p on p.id = r.reviewer_id where r.audit_id = $1`, [id])).rows : [];
    const visible = a && (a.claimant_id === meId || (a.status !== "draft" && (a.respondent_profile_id === meId || reviewers.some((r) => r.reviewer_id === meId))));
    if (!a || !visible) throw new ApiError(404, "not_found");
    const isClaimant = a.claimant_id === meId;
    let status = a.status;
    if (action === "start_review") {
      if (!isClaimant) throw new ApiError(403, "claimant_only");
      if (a.status !== "draft") throw new ApiError(409, "bad_state");
      const { values } = await currentParams(c);
      await c.query(`update rcs_audits set status = 'under_review', review_started_at = now(), respondent_deadline = now() + ($2 || ' days')::interval, params_snapshot = $3 where id = $1`,
        [id, String(values.auditRespondentDays), JSON.stringify(values)]);
      status = "under_review";
    } else if (action === "withdraw") {
      if (!isClaimant) throw new ApiError(403, "claimant_only");
      if (["published", "withdrawn", "closed"].includes(a.status)) throw new ApiError(409, "bad_state");
      await c.query(`update rcs_audits set status = 'withdrawn' where id = $1`, [id]);
      const w = await c.query<{ id: string }>(`insert into rcs_audit_items (audit_id, author_id, kind, body) values ($1,$2,'withdrawal','Withdrawn by the claimant.') returning id`, [id, meId]);
      await record(c, "audit_item", w.rows[0].id);
      status = "withdrawn";
    } else if (action === "consent_publication") {
      if (!isClaimant) throw new ApiError(403, "claimant_only");
      await c.query(`update rcs_audits set claimant_consents_publication = true where id = $1`, [id]);
    } else if (action === "publish") {
      const r = reviewers.find((x) => x.reviewer_id === meId);
      if (!isClaimant && !(r && r.independent && r.status === "active")) throw new ApiError(403, "claimant_or_independent_reviewer");
      const items = (await c.query<{ id: string; kind: string; author_id: string | null; responds_to: string | null }>(`select id, kind, author_id, responds_to from rcs_audit_items where audit_id = $1`, [id])).rows;
      const checks = publicationChecks(a, reviewers, items, fromSnapshot(a.params_snapshot).auditMinReviewers);
      if (!checks.every((x) => x.passed)) throw new ApiError(409, "publication_conditions_unmet", undefined, { checks });
      await c.query(`update rcs_audits set status = 'published' where id = $1`, [id]);
      status = "published";
    } else {
      if (!isClaimant) throw new ApiError(403, "claimant_only");
      await c.query(`update rcs_audits set status = 'closed' where id = $1`, [id]);
      status = "closed";
    }
    await audit({ actorId: userId, orgId: null, action: `rcs.audit.${action}`, targetType: "rcs_audit", targetId: id }, c);
    return { status };
  });
}

export async function joinAsReviewer(meId: string, userId: string, id: string, r: { coiDeclared: boolean; coiStatement: string | null }) {
  const a = await q1<AuditRow>(`select * from rcs_audits where id = $1`, [id]);
  // Reviewers come from the membership once review has started; drafts are invisible.
  if (!a || a.status === "draft" || a.status === "withdrawn") throw new ApiError(404, "not_found");
  if (a.status !== "under_review" && a.status !== "findings_recorded") throw new ApiError(409, "bad_state");
  if (meId === a.claimant_id || meId === a.respondent_profile_id) throw new ApiError(422, "party_cannot_review");
  // Reviewers read private claims, so new accounts cannot join at all (not merely "not counted").
  const age = await q1<{ d: number }>(`select extract(epoch from now() - created_at)::float / 86400 d from rcs_profiles where id = $1`, [meId]);
  if ((age?.d ?? 0) < fromSnapshot(a.params_snapshot).newAccountDays) throw new ApiError(403, "account_too_new");
  const issues: string[] = [];
  if (r.coiDeclared) issues.push("coi_declared");
  if (a.claimant_id) for (const l of await linkIssues(meId, a.claimant_id)) issues.push(`claimant:${l}`);
  if (a.respondent_profile_id) for (const l of await linkIssues(meId, a.respondent_profile_id)) issues.push(`respondent:${l}`);
  await q(`insert into rcs_audit_reviewers (audit_id, reviewer_id, coi_declared, coi_statement, independent, independence_issues) values ($1,$2,$3,$4,$5,$6)`,
    [id, meId, r.coiDeclared, r.coiStatement, issues.length === 0, issues]);
  await audit({ actorId: userId, orgId: null, action: "rcs.audit.review_join", targetType: "rcs_audit", targetId: id, detail: { issues } });
  return { independent: issues.length === 0, independenceIssues: issues };
}

export async function recuse(meId: string, userId: string, id: string) {
  const r = await q(`update rcs_audit_reviewers set status = 'recused' where audit_id = $1 and reviewer_id = $2 and status = 'active' returning audit_id`, [id, meId]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.audit.recuse", targetType: "rcs_audit", targetId: id });
}

/** Who may add which kind of item. */
const ALLOWED: Record<string, Role[]> = {
  evidence: ["claimant", "respondent"],
  counterevidence: ["respondent", "reviewer"],
  response: ["claimant", "respondent"],
  correction: ["claimant", "respondent", "reviewer"],
  finding: ["reviewer"],
  objection: ["claimant", "respondent"],
  objection_decision: ["reviewer"],
};

export async function addItem(meId: string, userId: string, id: string, it: In<typeof AuditItemSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<AuditRow>(`select * from rcs_audits where id = $1 for update`, [id]);
    const a = rows[0];
    const rv = a ? (await c.query<{ independent: boolean; status: string }>(`select independent, status from rcs_audit_reviewers where audit_id = $1 and reviewer_id = $2`, [id, meId])).rows[0] : undefined;
    const role = a ? roleOf(a, meId, !!rv) : "member";
    const visible = a && (role === "claimant" || (a.status !== "draft" && role !== "member"));
    if (!a || !visible) throw new ApiError(404, "not_found");
    if (["withdrawn", "closed", "published"].includes(a.status)) throw new ApiError(409, "audit_closed");
    if (a.status === "draft" && it.kind !== "evidence") throw new ApiError(409, "start_review_first");
    if (!ALLOWED[it.kind].includes(role)) throw new ApiError(403, "not_allowed_for_role", undefined, { role });
    if ((it.kind === "finding" || it.kind === "objection_decision") && !(rv && rv.status === "active")) throw new ApiError(403, "active_reviewer_only");
    if (it.respondsTo) {
      const t = (await c.query<{ kind: string; author_id: string | null }>(`select kind, author_id from rcs_audit_items where id = $1 and audit_id = $2`, [it.respondsTo, id])).rows[0];
      if (!t) throw new ApiError(404, "item_not_found");
      if (it.kind === "correction" && t.author_id !== meId) throw new ApiError(403, "correct_own_items_only");
      if (it.kind === "objection" && t.kind !== "finding") throw new ApiError(422, "objections_concern_findings");
      if (it.kind === "objection_decision") {
        if (t.kind !== "objection") throw new ApiError(422, "decides_objections_only");
        // Not the reviewer whose finding is objected to.
        const f = (await c.query<{ author_id: string | null }>(`select f.author_id from rcs_audit_items o join rcs_audit_items f on f.id = o.responds_to where o.id = $1`, [it.respondsTo])).rows[0];
        if (f?.author_id === meId) throw new ApiError(422, "resolver_not_independent");
      }
    } else if (it.kind === "objection" || it.kind === "correction") throw new ApiError(400, "responds_to_required");
    const ins = await c.query<{ id: string }>(
      `insert into rcs_audit_items (audit_id, author_id, kind, aspect, finding_status, evidence_level, body, responds_to) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [id, meId, it.kind, it.aspect, it.findingStatus, it.evidenceLevel, it.body, it.respondsTo]);
    await record(c, "audit_item", ins.rows[0].id);
    if (it.kind === "finding" && a.status === "under_review") await c.query(`update rcs_audits set status = 'findings_recorded' where id = $1`, [id]);
    await audit({ actorId: userId, orgId: null, action: `rcs.audit.item.${it.kind}`, targetType: "rcs_audit", targetId: id }, c);
    return ins.rows[0];
  });
}

/** Open audits that need reviewers, without claim details: concern and dates only. */
export async function auditsNeedingReview(meId: string) {
  return q(`select a.id, a.concern, a.review_started_at, (select count(*)::int from rcs_audit_reviewers r where r.audit_id = a.id and r.status = 'active') reviewers
              from rcs_audits a where a.status in ('under_review','findings_recorded') and a.claimant_id is distinct from $1 and a.respondent_profile_id is distinct from $1
               and not exists (select 1 from rcs_audit_reviewers r where r.audit_id = a.id and r.reviewer_id = $1) order by a.review_started_at limit 50`, [meId]);
}
