import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { canSeeWork } from "./auth";
import { PARAMS } from "./constants";
import { currentParams, linkIssues, verificationCycle } from "./links";
import { fromSnapshot } from "./params";
import { record } from "./ledger";
import type { ObjectionSchema, OwnerResponseSchema, RequestSchema, ResolveSchema, VerificationSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

export type IndependenceIssue = "owner" | "contributor" | "requester" | "coi_declared" | "reciprocal" | "rotation_limit" | "new_account"
  | "shared_affiliation" | "invite_link" | "coauthor" | "guarantee_link" | "verification_cycle";

/**
 * Independence is decided by rules, not by the number of approvals. A non-independent check is kept
 * on record and shown, but never counts towards "supported".
 */
export function independenceIssues(
  f: { isOwner: boolean; isContributor: boolean; isRequester: boolean; coiDeclared: boolean; reciprocal: boolean; priorChecksOfOwner: number; accountAgeDays: number },
  p: { rotationLimit: number; newAccountDays: number } = PARAMS,
  links: IndependenceIssue[] = [],
): IndependenceIssue[] {
  const out: IndependenceIssue[] = [];
  if (f.isOwner) out.push("owner");
  if (f.isContributor) out.push("contributor");
  if (f.isRequester) out.push("requester");
  if (f.coiDeclared) out.push("coi_declared");
  if (f.reciprocal) out.push("reciprocal");
  if (f.priorChecksOfOwner >= p.rotationLimit) out.push("rotation_limit");
  // Limits throwaway accounts made to inflate verification; the account can still verify, it just does not count yet.
  if (f.accountAgeDays < p.newAccountDays) out.push("new_account");
  for (const l of links) if (!out.includes(l)) out.push(l);
  return out;
}

export type Summary = {
  state: "no_independent_verification" | "single_verifier_only" | "supported" | "not_supported" | "contested" | "inconclusive";
  independent: { supports: number; doesNotSupport: number; inconclusive: number; groups: number };
  nonIndependent: number;
};

/** Summarises a request. A single verifier, however senior, cannot make a claim "supported". */
export function summarise(
  vs: { outcome: string; independent: boolean; status: string; affiliation: string | null; verifier_id: string | null }[],
  p: { supportedMinVerifiers: number; supportedMinGroups: number } = PARAMS,
): Summary {
  const live = vs.filter((v) => v.status === "active");
  const ind = live.filter((v) => v.independent);
  const count = (o: string) => ind.filter((v) => v.outcome === o).length;
  const supporters = ind.filter((v) => v.outcome === "supports");
  // Unaffiliated verifiers each form their own group.
  const groups = new Set(supporters.map((v) => (v.affiliation ? `a:${v.affiliation.trim().toLowerCase()}` : `p:${v.verifier_id}`))).size;
  const s = count("supports"), n = count("does_not_support"), i = count("inconclusive");
  let state: Summary["state"];
  if (ind.length === 0) state = "no_independent_verification";
  else if (s > 0 && n > 0) state = "contested";
  else if (s >= p.supportedMinVerifiers && groups >= p.supportedMinGroups) state = "supported";
  else if (n >= p.supportedMinVerifiers) state = "not_supported";
  else if (ind.length === 1 && s + n === 1) state = "single_verifier_only";
  else state = "inconclusive";
  return { state, independent: { supports: s, doesNotSupport: n, inconclusive: i, groups }, nonIndependent: live.length - ind.length };
}

async function targetBelongs(workId: string, type: string, id: string) {
  if (type === "work") return id === workId;
  if (type === "relation_claim") return !!(await q1(`select 1 from rcs_relation_claims where id = $1 and (from_work = $2 or to_work = $2)`, [id, workId]));
  const table = type === "evidence" ? "rcs_evidence" : type === "attribution" ? "rcs_attributions" : "rcs_contributions";
  return !!(await q1(`select 1 from ${table} where id = $1 and work_id = $2`, [id, workId]));
}

export async function createRequest(meId: string, userId: string, r: In<typeof RequestSchema>) {
  const w = await q1<{ owner_id: string }>(`select w.owner_id from rcs_works w where w.id = $2 and ${canSeeWork("w", 1)}`, [meId, r.workId]);
  if (!w) throw new ApiError(404, "not_found");
  if (!(await targetBelongs(r.workId, r.targetType, r.targetId))) throw new ApiError(422, "target_not_in_work");
  const { 0: row } = await q<{ id: string }>(
    `insert into rcs_verification_requests (work_id, target_type, target_id, kind, question, requested_by, params_snapshot) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [r.workId, r.targetType, r.targetId, r.kind, r.question, meId, JSON.stringify((await currentParams()).values)],
  );
  await audit({ actorId: userId, orgId: null, action: "rcs.request.create", targetType: "rcs_request", targetId: row.id, detail: { kind: r.kind } });
  return row;
}

/** The work owner's answer to a request, typically to counterevidence. */
export async function respondToRequest(meId: string, userId: string, id: string, r: In<typeof OwnerResponseSchema>) {
  const rows = await q(`update rcs_verification_requests vr set owner_response = $3, owner_responded_at = now()
                          from rcs_works w where vr.id = $1 and w.id = vr.work_id and w.owner_id = $2 returning vr.id`, [id, meId, r.response]);
  if (!rows.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.request.respond", targetType: "rcs_request", targetId: id });
}

export async function listRequests(meId: string) {
  const reqs = await q<{ id: string; work_id: string; work_title: string; owner_id: string; target_type: string; target_id: string; kind: string; question: string; status: string; owner_response: string | null; created_at: string; requested_by: string | null; requester_handle: string | null; params_snapshot: unknown }>(
    `select vr.id, vr.work_id, w.title work_title, w.owner_id, vr.target_type, vr.target_id, vr.kind, vr.question, vr.status, vr.owner_response, vr.created_at,
            vr.requested_by, p.handle requester_handle, vr.params_snapshot
       from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id left join rcs_profiles p on p.id = vr.requested_by
      where ${canSeeWork("w", 1)} order by vr.created_at desc limit 200`, [meId],
  );
  if (!reqs.length) return [];
  const vs = await q<{ id: string; request_id: string; verifier_id: string | null; verifier_handle: string | null; affiliation: string | null; outcome: string; method: string; coi_declared: boolean; coi_statement: string | null; independent: boolean; independence_issues: string[]; status: string; status_reason: string | null; corrects_id: string | null; created_at: string }>(
    `select v.id, v.request_id, v.verifier_id, p.handle verifier_handle, p.affiliation, v.outcome, v.method, v.coi_declared, v.coi_statement, v.independent,
            v.independence_issues, v.status, v.status_reason, v.corrects_id, v.created_at
       from rcs_verifications v left join rcs_profiles p on p.id = v.verifier_id where v.request_id = any($1) order by v.created_at`, [reqs.map((r) => r.id)],
  );
  const objs = await q<{ id: string; verification_id: string; objector_id: string | null; grounds: string; status: string; resolution: string | null }>(
    `select id, verification_id, objector_id, grounds, status, resolution from rcs_verification_objections where verification_id = any($1) order by created_at`, [vs.map((v) => v.id)],
  );
  return reqs.map((r) => {
    const mine = vs.filter((v) => v.request_id === r.id).map((v) => ({ ...v, objections: objs.filter((o) => o.verification_id === v.id) }));
    return { ...r, verifications: mine, summary: summarise(mine, fromSnapshot(r.params_snapshot)) };
  });
}

export async function submitVerification(meId: string, userId: string, requestId: string, v: In<typeof VerificationSchema>) {
  const r = await q1<{ id: string; work_id: string; owner_id: string; requested_by: string | null; status: string; params_snapshot: unknown }>(
    `select vr.id, vr.work_id, w.owner_id, vr.requested_by, vr.status, vr.params_snapshot from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id
      where vr.id = $2 and ${canSeeWork("w", 1)}`, [meId, requestId],
  );
  if (!r) throw new ApiError(404, "not_found");
  if (r.status !== "open") throw new ApiError(409, "request_closed");
  const isContributor = !!(await q1(`select 1 from rcs_contributions where work_id = $1 and contributor_profile_id = $2 and status <> 'withdrawn'`, [r.work_id, meId]));
  // Reciprocity: the owner (or a contributor) of this work verified one of my works recently.
  const reciprocal = !!(await q1(
    `select 1 from rcs_verifications v join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id
      where w.owner_id = $1 and v.verifier_id = $2 and v.status = 'active' and v.created_at > now() - ($3 || ' days')::interval`,
    [meId, r.owner_id, String(PARAMS.reciprocityWindowDays)],
  ));
  const prior = await q1<{ n: number }>(
    `select count(*)::int n from rcs_verifications v join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id
      where w.owner_id = $1 and v.verifier_id = $2 and v.status in ('active','corrected') and v.corrects_id is null and v.created_at > now() - ($3 || ' days')::interval`,
    [r.owner_id, meId, String(PARAMS.rotationWindowDays)],
  );
  const age = await q1<{ d: number }>(`select extract(epoch from now() - created_at)::float / 86400 d from rcs_profiles where id = $1`, [meId]);
  // Rules in force when the request was opened apply to it (no retroactive change).
  const p = fromSnapshot(r.params_snapshot);
  const links: IndependenceIssue[] = r.owner_id === meId ? [] : await linkIssues(meId, r.owner_id);
  if (r.owner_id !== meId && (await verificationCycle(meId, r.owner_id, PARAMS.reciprocityWindowDays))) links.push("verification_cycle");
  const issues = independenceIssues({ isOwner: r.owner_id === meId, isContributor, isRequester: r.requested_by === meId, coiDeclared: v.coiDeclared, reciprocal, priorChecksOfOwner: prior?.n ?? 0, accountAgeDays: age?.d ?? 0 }, p, links);
  return tx(async (c) => {
    if (v.correctsId) {
      // A correction replaces the verifier's own earlier result; the earlier one stays on record.
      const old = await c.query(`update rcs_verifications set status = 'corrected', status_reason = 'corrected by verifier' where id = $1 and verifier_id = $2 and request_id = $3 and status = 'active' returning id`, [v.correctsId, meId, requestId]);
      if (!old.rowCount) throw new ApiError(404, "nothing_to_correct");
    }
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_verifications (request_id, verifier_id, outcome, method, coi_declared, coi_statement, independent, independence_issues, corrects_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [requestId, meId, v.outcome, v.method, v.coiDeclared, v.coiStatement, issues.length === 0, issues, v.correctsId],
    );
    await record(c, "verification", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: v.correctsId ? "rcs.verification.correct" : "rcs.verification.submit", targetType: "rcs_verification", targetId: rows[0].id, detail: { independent: issues.length === 0, issues } }, c);
    return { id: rows[0].id, independent: issues.length === 0, independenceIssues: issues };
  });
}

/** A verifier steps down (recusal / rotation). The result stays visible but no longer counts. */
export async function withdrawVerification(meId: string, userId: string, id: string, reason: string) {
  const r = await q(`update rcs_verifications set status = 'withdrawn', status_reason = $3 where id = $1 and verifier_id = $2 and status = 'active' returning id`, [id, meId, reason]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.verification.withdraw", targetType: "rcs_verification", targetId: id });
}

export async function objectToVerification(meId: string, userId: string, verificationId: string, o: In<typeof ObjectionSchema>) {
  const v = await q1<{ verifier_id: string | null }>(
    `select v.verifier_id from rcs_verifications v join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id
      where v.id = $2 and ${canSeeWork("w", 1)}`, [meId, verificationId],
  );
  if (!v) throw new ApiError(404, "not_found");
  if (v.verifier_id === meId) throw new ApiError(422, "use_correction");
  const { 0: row } = await q<{ id: string }>(`insert into rcs_verification_objections (verification_id, objector_id, grounds) values ($1,$2,$3) returning id`, [verificationId, meId, o.grounds]);
  await audit({ actorId: userId, orgId: null, action: "rcs.objection.create", targetType: "rcs_verification", targetId: verificationId });
  return row;
}

/**
 * Resolution by a third member: not the objector, not the verifier, not the work owner.
 * An upheld objection excludes the verification from every count; it is not deleted.
 */
export async function resolveObjection(meId: string, userId: string, objectionId: string, r: In<typeof ResolveSchema>) {
  const o = await q1<{ id: string; verification_id: string; objector_id: string | null; verifier_id: string | null; owner_id: string; status: string }>(
    `select o.id, o.verification_id, o.objector_id, v.verifier_id, w.owner_id, o.status from rcs_verification_objections o
       join rcs_verifications v on v.id = o.verification_id join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id
      where o.id = $2 and ${canSeeWork("w", 1)}`, [meId, objectionId],
  );
  if (!o) throw new ApiError(404, "not_found");
  if (o.status !== "open") throw new ApiError(409, "already_resolved");
  if ([o.objector_id, o.verifier_id, o.owner_id].includes(meId)) throw new ApiError(422, "resolver_not_independent");
  await tx(async (c) => {
    await c.query(`update rcs_verification_objections set status = $2, resolution = $3, resolved_by = $4, resolved_at = now() where id = $1`, [objectionId, r.decision, r.resolution, meId]);
    if (r.decision === "upheld") await c.query(`update rcs_verifications set status = 'excluded', status_reason = 'objection upheld' where id = $1 and status = 'active'`, [o.verification_id]);
    await audit({ actorId: userId, orgId: null, action: "rcs.objection.resolve", targetType: "rcs_objection", targetId: objectionId, detail: { decision: r.decision } }, c);
  });
}
