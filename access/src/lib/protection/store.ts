import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { CANDIDATES, PROFILE, clocks, evidenceProblems, obligationState, restrictionProblems, reviewProblems, type Candidate, type Clocks, type ProfileDim } from "./core";
import type {
  CandidateSchema, CaseSchema, DeliverySchema, EvidenceSchema, FindingSchema, FulfilSchema, ObligationSchema, ProfileSchema, RestrictionSchema, ReviewSchema,
} from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
type Row = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const today = () => new Date().toISOString().slice(0, 10);

/** Book VII §9: a module that has expired keeps its records readable but accepts nothing new. */
async function institutionOperating() {
  const r = await q1<{ status: string }>(`select status from cx_institutions where code = 'PROTECTION'`);
  if (!r || r.status !== "operating") throw new ApiError(409, "institution_not_operating");
}

async function caseRow(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "case_not_found");
  const r = await q1<Row>(`select * from po_cases where id = $1`, [id]);
  if (!r) throw new ApiError(404, "case_not_found");
  return r;
}

async function restrictionRow(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "restriction_not_found");
  const r = await q1<Row>(`select * from po_restrictions where id = $1`, [id]);
  if (!r) throw new ApiError(404, "restriction_not_found");
  return r;
}

export async function listCases() {
  return q<Row>(`select c.id, c.code, c.operation, c.endpoint, c.data_kind, c.created_at,
                        (select count(*)::int from po_evidence e where e.case_id = c.id) evidence,
                        (select count(*)::int from po_restrictions r where r.case_id = c.id and r.lifted_at is null) active_restrictions
                   from po_cases c order by c.created_at desc limit 200`);
}

export async function createCase(meId: string, userId: string, p: In<typeof CaseSchema>) {
  await institutionOperating();
  if (await q1(`select 1 from po_cases where code = $1`, [p.code])) throw new ApiError(409, "code_taken");
  const row = await q1<{ id: string }>(
    `insert into po_cases (code, operation, endpoint, boundary, horizon, rule_version, data_kind, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [p.code, p.operation, p.endpoint, p.boundary, p.horizon, p.ruleVersion, p.dataKind, meId]);
  await audit({ actorId: userId, orgId: null, action: "po.case.create", targetType: "po_case", targetId: row!.id });
  return row!;
}

export async function caseDetail(id: string) {
  const c = await caseRow(id);
  const [evidence, candidates, profile, restrictions, refusals, obligations] = await Promise.all([
    q<Row>(`select * from po_evidence where case_id = $1 order by created_at`, [id]),
    q<Row>(`select k.*, e.ms, e.time_window from po_candidates k left join po_evidence e on e.id = k.evidence_id where k.case_id = $1 order by k.created_at`, [id]),
    q<Row>(`select * from po_profile where case_id = $1 order by created_at`, [id]),
    q<Row>(`select * from po_restrictions where case_id = $1 order by created_at`, [id]),
    q<Row>(`select id, attempted_scope, attempted_ground, codes, created_at from po_refusals where case_id = $1 order by created_at`, [id]),
    q<Row>(`select * from po_obligations where case_id = $1 order by due_on`, [id]),
  ]);
  const ids = restrictions.map((r) => r.id);
  const [reviews, findings, deliveries] = ids.length ? await Promise.all([
    q<Row>(`select * from po_reviews where restriction_id = any($1) order by created_at`, [ids]),
    q<Row>(`select * from po_findings where restriction_id = any($1) order by created_at`, [ids]),
    q<Row>(`select * from po_deliveries where restriction_id = any($1) order by created_at`, [ids]),
  ]) : [[], [], []];
  const t = today();
  const latest = new Map<Candidate, Row>();
  for (const k of candidates) latest.set(k.candidate, k);
  const profileByDim = new Map<ProfileDim, Row[]>();
  for (const p of profile) profileByDim.set(p.dimension, [...(profileByDim.get(p.dimension) ?? []), p]);
  return {
    case: c,
    evidence: evidence.map((e) => ({ ...e })),
    candidates: CANDIDATES.map((k) => ({ candidate: k, latest: latest.get(k) ?? null, history: candidates.filter((x) => x.candidate === k).length })),
    profile: PROFILE.map((d) => ({ dimension: d, entries: profileByDim.get(d) ?? [] })),
    restrictions: restrictions.map((r): Row & { reviews: Row[]; findings: Row[]; deliveries: Row[]; clocks: Clocks } => {
      const rv = reviews.filter((x) => x.restriction_id === r.id), fd = findings.filter((x) => x.restriction_id === r.id), dl = deliveries.filter((x) => x.restriction_id === r.id);
      return {
        ...r, reviews: rv, findings: fd, deliveries: dl,
        clocks: clocks({
          liftedAt: r.lifted_at ? new Date(r.lifted_at).toISOString() : null, reviewDue: String(isoDate(r.review_due)), today: t,
          reviews: rv.map((x) => ({ outcome: x.outcome, next_review_due: x.next_review_due ? isoDate(x.next_review_due) : null, created_at: new Date(x.created_at).toISOString() })),
          findings: fd.map((x) => ({ status: x.status, created_at: new Date(x.created_at).toISOString() })),
          deliveries: dl.map((x) => ({ kind: x.kind, adequacy: x.adequacy, created_at: new Date(x.created_at).toISOString() })),
        }),
      };
    }),
    refusals,
    obligations: obligations.map((o): Row & { state: ReturnType<typeof obligationState> } => ({ ...o, state: obligationState({ due_on: isoDate(o.due_on), fulfilled_on: o.fulfilled_on }, t) })),
  };
}

/** pg returns `date` columns as local-midnight Date objects; read them back as the calendar date stored. */
function isoDate(d: Date | string): string {
  if (typeof d === "string") return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function addEvidence(meId: string, userId: string, id: string, e: In<typeof EvidenceSchema>) {
  await institutionOperating();
  await caseRow(id);
  const problems = evidenceProblems(e);
  if (problems.length) throw new ApiError(422, problems[0]);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_evidence (case_id, ms, time_window, bridge, status, claim, source, address_domain, s_scale, s_size, s_speed, s_structure, s_sensitivity, occurred_at, acquired_at, verified_at, losses, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
      [id, e.ms, e.window, e.bridge, e.status, e.claim, e.source, e.addressDomain, e.sScale, e.sSize, e.sSpeed, e.sStructure, e.sSensitivity,
       e.occurredAt, e.acquiredAt, e.verifiedAt, e.losses, meId]);
    await record(c, "po_evidence", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "po.evidence", targetType: "po_case", targetId: id, detail: { ms: e.ms, window: e.window, status: e.status } }, c);
    return rows[0];
  });
}

/** §6: a candidate is present or absent only with an evidence record of this case; otherwise it stays unresolved. */
export async function describeCandidate(meId: string, userId: string, id: string, k: In<typeof CandidateSchema>) {
  await institutionOperating();
  await caseRow(id);
  if (k.state !== "unresolved") {
    if (!k.evidenceId) throw new ApiError(422, "candidate_evidence_required");
    const ev = await q1(`select 1 from po_evidence where id = $1 and case_id = $2`, [k.evidenceId, id]);
    if (!ev) throw new ApiError(422, "evidence_not_in_case");
  }
  const row = await q1<{ id: string }>(
    `insert into po_candidates (case_id, candidate, state, evidence_id, note, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [id, k.candidate, k.state, k.state === "unresolved" ? null : k.evidenceId, k.note, meId]);
  await audit({ actorId: userId, orgId: null, action: "po.candidate", targetType: "po_case", targetId: id, detail: { candidate: k.candidate, state: k.state } });
  return row!;
}

export async function addProfile(meId: string, userId: string, id: string, p: In<typeof ProfileSchema>) {
  await institutionOperating();
  await caseRow(id);
  if ((p.status === "supported" || p.status === "contradicted") && !p.evidence) throw new ApiError(422, "evidence_required");
  const row = await q1<{ id: string }>(
    `insert into po_profile (case_id, dimension, bearer, status, evidence, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [id, p.dimension, p.bearer, p.status, p.evidence, meId]);
  await audit({ actorId: userId, orgId: null, action: "po.profile", targetType: "po_case", targetId: id, detail: { dimension: p.dimension } });
  return row!;
}

/**
 * §9.1, §9.4: a scoped restriction of one operation. A refused attempt (prohibited ground, a function that is
 * never restrictable, a conflicted decider, missing justification) is kept in po_refusals and answered 422.
 */
export async function restrict(meId: string, userId: string, id: string, r: In<typeof RestrictionSchema>) {
  await institutionOperating();
  await caseRow(id);
  const decidedOn = today();
  const problems = restrictionProblems({ ...r, decidedOn });
  if (problems.length) {
    const refusal = await q1<{ id: string }>(
      `insert into po_refusals (case_id, attempted_scope, attempted_ground, codes, attempted_by) values ($1,$2,$3,$4,$5) returning id`,
      [id, r.scope, r.ground, problems, meId]);
    await audit({ actorId: userId, orgId: null, action: "po.restriction.refused", targetType: "po_case", targetId: id, detail: { codes: problems, refusalId: refusal!.id } });
    throw new ApiError(422, problems[0]);
  }
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_restrictions (case_id, channel, scope, ground, evidence, authority, decided_office, concerns_office, alternative_route, victim_safety, decided_on, review_due, decided_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [id, r.channel, r.scope, r.ground, r.evidence, r.authority, r.decidedOffice, r.concernsOffice, r.alternativeRoute, r.victimSafety, decidedOn, r.reviewDue, meId]);
    await record(c, "po_restriction", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "po.restriction", targetType: "po_restriction", targetId: rows[0].id, detail: { scope: r.scope } }, c);
    return rows[0];
  });
}

/** §10.6, §12.2: an independent review that can change the result. Lifting writes lifted_at; history stays. */
export async function review(meId: string, userId: string, rid: string, v: In<typeof ReviewSchema>) {
  await institutionOperating();
  const r = await restrictionRow(rid);
  const prior = await q<{ outcome: string }>(`select outcome from po_reviews where restriction_id = $1 order by created_at`, [rid]);
  const problems = reviewProblems(
    { decidedOffice: r.decided_office, concernsOffice: r.concerns_office, liftedAt: r.lifted_at, reviews: prior },
    { ...v, sameMemberAsDecider: r.decided_by === meId, reviewedOn: today() });
  if (problems.length) throw new ApiError(problems[0] === "already_lifted" ? 409 : 422, problems[0]);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_reviews (restriction_id, outcome, reviewer_office, reason, next_review_due, reviewed_by) values ($1,$2,$3,$4,$5,$6) returning id`,
      [rid, v.outcome, v.reviewerOffice, v.reason, v.outcome === "retain" ? v.nextReviewDue : null, meId]);
    if (v.outcome === "lift") await c.query(`update po_restrictions set lifted_at = now() where id = $1`, [rid]);
    await record(c, "po_review", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: `po.review.${v.outcome}`, targetType: "po_restriction", targetId: rid }, c);
    return rows[0];
  });
}

export async function addFinding(meId: string, userId: string, rid: string, f: In<typeof FindingSchema>) {
  await institutionOperating();
  await restrictionRow(rid);
  if (f.status !== "unresolved" && !f.evidence) throw new ApiError(422, "evidence_required");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_findings (restriction_id, status, evidence, created_by) values ($1,$2,$3,$4) returning id`, [rid, f.status, f.evidence, meId]);
    await record(c, "po_finding", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "po.finding", targetType: "po_restriction", targetId: rid, detail: { status: f.status } }, c);
    return rows[0];
  });
}

/** Restoration is a delivery with evidence, not a change of file status. One original delivery per restriction. */
export async function addDelivery(meId: string, userId: string, rid: string, d: In<typeof DeliverySchema>) {
  await institutionOperating();
  await restrictionRow(rid);
  if (d.kind === "original" && (await q1(`select 1 from po_deliveries where restriction_id = $1 and kind = 'original'`, [rid]))) throw new ApiError(409, "original_already_delivered");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_deliveries (restriction_id, kind, adequacy, evidence, created_by) values ($1,$2,$3,$4,$5) returning id`, [rid, d.kind, d.adequacy, d.evidence, meId]);
    await record(c, "po_delivery", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: `po.delivery.${d.kind}`, targetType: "po_restriction", targetId: rid }, c);
    return rows[0];
  });
}

export async function addObligation(meId: string, userId: string, id: string, o: In<typeof ObligationSchema>) {
  await institutionOperating();
  await caseRow(id);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into po_obligations (case_id, bearer, description, due_on, created_by) values ($1,$2,$3,$4,$5) returning id`, [id, o.bearer, o.description, o.dueOn, meId]);
    await record(c, "po_obligation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "po.obligation", targetType: "po_case", targetId: id }, c);
    return rows[0];
  });
}

/** An obligation is discharged only by fulfilment evidence; a change of role or membership does not discharge it. */
export async function fulfil(meId: string, userId: string, oid: string, f: In<typeof FulfilSchema>) {
  await institutionOperating();
  if (!UUID.test(oid)) throw new ApiError(404, "obligation_not_found");
  const o = await q1<Row>(`select * from po_obligations where id = $1`, [oid]);
  if (!o) throw new ApiError(404, "obligation_not_found");
  if (o.fulfilled_on) throw new ApiError(409, "already_fulfilled");
  await q(`update po_obligations set fulfilled_on = $2, fulfilment_evidence = $3 where id = $1`, [oid, f.fulfilledOn, f.evidence]);
  await audit({ actorId: userId, orgId: null, action: "po.obligation.fulfil", targetType: "po_obligation", targetId: oid, detail: { by: meId } });
  return { id: oid };
}
