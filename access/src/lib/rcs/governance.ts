import "server-only";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { PARAMS, days } from "./constants";
import { record } from "./ledger";
import { currentParams } from "./links";
import { paramDiff, validateProposedParams } from "./params";
import type { CommentSchema, ProposalSchema, ResolveSchema, VoteSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * A majority alone does not make a rule change legitimate. Adoption needs every check below, first
 * for a time-limited trial and again, after the trial, for confirmation. Votes are one member, one
 * vote: no weighting by credit, seniority, funding or role, and no role can adopt a rule directly.
 */
export type Check = { check: string; passed: boolean; detail: string };

export type TallyInput = {
  now: Date;
  windowEndsAt: Date;
  members: number;
  votes: { voter: string; choice: string; affiliation: string | null; affected?: boolean }[];
  proposer: string | null;
  objections: { id: string; answered: boolean }[];
  openAppeals: number;
};

export function legitimacyChecks(t: TallyInput): Check[] {
  const voters = t.votes.length;
  const yes = t.votes.filter((v) => v.choice === "yes");
  const no = t.votes.filter((v) => v.choice === "no").length;
  const quorum = Math.max(PARAMS.quorumMin, Math.ceil(PARAMS.quorumShare * t.members));
  const share = yes.length + no ? yes.length / (yes.length + no) : 0;
  const byAff = new Map<string, number>();
  for (const v of yes) if (v.affiliation) byAff.set(v.affiliation.trim().toLowerCase(), (byAff.get(v.affiliation.trim().toLowerCase()) ?? 0) + 1);
  const topAff = Math.max(0, ...byAff.values());
  const unanswered = t.objections.filter((o) => !o.answered).length;
  return [
    { check: "deliberation_period", passed: t.now >= t.windowEndsAt, detail: `window ends ${t.windowEndsAt.toISOString()}` },
    { check: "quorum", passed: voters >= quorum, detail: `${voters} of ${quorum} required voters (${t.members} members)` },
    { check: "supermajority", passed: share >= PARAMS.supermajority, detail: `${yes.length} yes, ${no} no; needs ≥ ${Math.round(PARAMS.supermajority * 100)}% of yes+no` },
    { check: "support_beyond_proposer", passed: yes.some((v) => v.voter !== t.proposer), detail: "at least one member other than the proposer votes yes" },
    { check: "no_affiliation_concentration", passed: yes.length === 0 || topAff / yes.length <= PARAMS.maxAffiliationShareOfYes, detail: `largest single affiliation supplies ${topAff} of ${yes.length} yes votes; limit ${PARAMS.maxAffiliationShareOfYes * 100}%` },
    { check: "objections_answered", passed: unanswered === 0, detail: `${unanswered} objection(s) without a response` },
    { check: "no_open_appeals", passed: t.openAppeals === 0, detail: `${t.openAppeals} open appeal(s)` },
    affectedConsent(t.votes),
  ];
}

/**
 * Phase 2.1: voters may declare that the change affects them directly. When any do, a majority of the
 * affected voters who voted yes or no must agree, so that a majority cannot adopt a change against the
 * people it is about. Declaring is self-assessed and visible as a count; it does not give extra votes.
 */
function affectedConsent(votes: TallyInput["votes"]): Check {
  const aff = votes.filter((v) => v.affected && (v.choice === "yes" || v.choice === "no"));
  const yes = aff.filter((v) => v.choice === "yes").length;
  return { check: "affected_parties_consent", passed: aff.length === 0 || yes / aff.length > 0.5, detail: aff.length ? `${yes} of ${aff.length} voters who declared themselves affected vote yes; more than half needed` : "no voter declared being directly affected" };
}

/** Founding rules are seeded, never voted on, and expire so that members must reconfirm them. */
export async function insertFoundingRule(c: PoolClient, r: { code: string; title: string; body: string; expiresInDays: number; params?: Record<string, number> }) {
  const { rows } = await c.query<{ id: string }>(
    `insert into rcs_rule_versions (code, version, title, body, status, founding, review_at, expires_at, params)
     values ($1, 1, $2, $3, 'active', true, now() + ($4 || ' days')::interval, now() + ($4 || ' days')::interval, $5) returning id`,
    [r.code, r.title, r.body, String(r.expiresInDays), JSON.stringify(r.params ?? {})],
  );
  await record(c, "rule_version", rows[0].id);
}

export async function listRules() {
  const rows = await q<{ id: string; code: string; version: number; title: string; body: string | null; status: string; founding: boolean; proposal_id: string | null; effective_from: Date; review_at: Date | null; expires_at: Date | null; params: Record<string, number> }>(
    `select id, code, version, title, body, status, founding, proposal_id, effective_from, review_at, expires_at, params from rcs_rule_versions order by code, version desc`,
  );
  const now = new Date();
  const codes = [...new Set(rows.map((r) => r.code))];
  return codes.map((code) => {
    const versions = rows.filter((r) => r.code === code);
    const current = versions.find((v) => v.status === "trial") ?? versions.find((v) => v.status === "active") ?? null;
    return {
      code,
      current,
      expired: !!current?.expires_at && current.expires_at < now,
      reviewDue: !!current?.review_at && current.review_at < now,
      history: versions,
    };
  });
}

export async function createProposal(meId: string, userId: string, p: In<typeof ProposalSchema>) {
  // Parameter changes are checked first: values outside the fixed bounds are never put to a vote.
  const proposedParams = p.kind === "retire" ? {} : (p.proposedParams ?? {});
  const errors = validateProposedParams(p.targetCode, proposedParams);
  if (errors.length) throw new ApiError(422, "params_out_of_bounds", undefined, { errors });
  const exists = await q1(`select 1 from rcs_rule_versions where code = $1 and status in ('active','trial')`, [p.targetCode]);
  if (p.kind === "new" && exists) throw new ApiError(409, "rule_exists");
  if (p.kind !== "new" && !exists) throw new ApiError(404, "rule_not_found");
  const open = await q1(`select 1 from rcs_proposals where target_code = $1 and status in ('deliberation','trial')`, [p.targetCode]);
  if (open) throw new ApiError(409, "proposal_already_open");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_proposals (kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, deliberation_ends_at, proposed_params)
       values ($1,$2,$3,$4,$5,$6,$7, now() + ($8 || ' days')::interval, $9) returning id`,
      [p.kind, p.targetCode, p.title, p.kind === "retire" ? null : p.proposedBody, p.reason, p.impactAssessment, meId, String(PARAMS.deliberationDays), JSON.stringify(proposedParams)],
    );
    await record(c, "proposal", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.proposal.create", targetType: "rcs_proposal", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function listProposals() {
  return q(`select p.id, p.kind, p.target_code, p.title, p.status, p.deliberation_ends_at, p.trial_until, p.created_at, pr.handle proposer_handle,
                   (select count(*)::int from rcs_proposal_comments c where c.proposal_id = p.id and c.kind = 'objection') objections
              from rcs_proposals p left join rcs_profiles pr on pr.id = p.proposer_id order by p.created_at desc limit 200`);
}

export async function proposalDetail(id: string) {
  const p = await q1<{ id: string; kind: string; target_code: string; title: string; proposed_body: string | null; reason: string; impact_assessment: string; proposer_id: string | null; proposer_handle: string | null; status: string; deliberation_ends_at: Date; trial_until: Date | null; decision_record: unknown; created_at: Date }>(
    `select p.*, pr.handle proposer_handle from rcs_proposals p left join rcs_profiles pr on pr.id = p.proposer_id where p.id = $1`, [id],
  );
  if (!p) throw new ApiError(404, "not_found");
  const [comments, votes, appeals, current] = await Promise.all([
    q(`select c.id, c.kind, c.body, c.responds_to, c.created_at, c.author_id, pr.handle author_handle from rcs_proposal_comments c left join rcs_profiles pr on pr.id = c.author_id where c.proposal_id = $1 order by c.created_at`, [id]),
    q<{ round: number; choice: string; n: number }>(`select round, choice, count(*)::int n from rcs_votes where proposal_id = $1 group by round, choice order by round, choice`, [id]),
    q(`select a.id, a.grounds, a.status, a.resolution, a.created_at, a.appellant_id, pr.handle appellant_handle, a.resolved_by from rcs_rule_appeals a left join rcs_profiles pr on pr.id = a.appellant_id where a.proposal_id = $1 order by a.created_at`, [id]),
    q1(`select code, version, title, body, status, params from rcs_rule_versions where code = $1 and status in ('active','trial') order by version desc limit 1`, [p.target_code]),
  ]);
  // Before and after: which parameter values the application would use, and from when.
  const now = await currentParams();
  const changes = paramDiff(now.values, (p as unknown as { proposed_params: Record<string, number> }).proposed_params ?? {});
  return { proposal: p, comments, votes, appeals, current, round: p.status === "trial" ? 2 : 1, changes,
    appliesTo: "Records opened after the change takes effect (trial or adoption). Existing requests, guarantees, audits, opportunities and all past contributions keep the values they were opened under." };
}

export async function addComment(meId: string, userId: string, proposalId: string, cIn: In<typeof CommentSchema>) {
  const p = await q1<{ status: string }>(`select status from rcs_proposals where id = $1`, [proposalId]);
  if (!p) throw new ApiError(404, "not_found");
  if (!["deliberation", "trial"].includes(p.status)) throw new ApiError(409, "proposal_closed");
  if (cIn.respondsTo) {
    const target = await q1<{ author_id: string | null }>(`select author_id from rcs_proposal_comments where id = $1 and proposal_id = $2`, [cIn.respondsTo, proposalId]);
    if (!target) throw new ApiError(404, "comment_not_found");
    if (target.author_id === meId) throw new ApiError(422, "cannot_answer_own_objection");
  }
  const { 0: row } = await q<{ id: string }>(`insert into rcs_proposal_comments (proposal_id, author_id, kind, body, responds_to) values ($1,$2,$3,$4,$5) returning id`, [proposalId, meId, cIn.kind, cIn.body, cIn.respondsTo]);
  await audit({ actorId: userId, orgId: null, action: "rcs.proposal.comment", targetType: "rcs_proposal", targetId: proposalId, detail: { kind: cIn.kind } });
  return row;
}

export async function vote(meId: string, userId: string, proposalId: string, v: In<typeof VoteSchema>) {
  const p = await q1<{ status: string; trial_until: Date | null }>(`select status, trial_until from rcs_proposals where id = $1`, [proposalId]);
  if (!p) throw new ApiError(404, "not_found");
  const round = p.status === "deliberation" ? 1 : p.status === "trial" ? 2 : 0;
  if (!round) throw new ApiError(409, "proposal_closed");
  await tx(async (c) => {
    await c.query(`insert into rcs_votes (proposal_id, round, voter_id, choice, affected) values ($1,$2,$3,$4,$5)
                   on conflict (proposal_id, round, voter_id) do update set choice = excluded.choice, affected = excluded.affected, created_at = now()`, [proposalId, round, meId, v.choice, v.affected]);
    await record(c, "vote", `${proposalId}:${round}:${meId}`);
    await audit({ actorId: userId, orgId: null, action: "rcs.proposal.vote", targetType: "rcs_proposal", targetId: proposalId, detail: { round } }, c);
  });
  return { round };
}

async function tallyInput(c: PoolClient, proposalId: string, round: number, windowEndsAt: Date, proposer: string | null): Promise<TallyInput> {
  const members = await c.query<{ n: number }>(`select count(*)::int n from rcs_profiles p join users u on u.id = p.user_id where p.deleted_at is null and u.disabled = false`);
  const votes = await c.query<{ voter: string; choice: string; affiliation: string | null; affected: boolean }>(
    `select v.voter_id voter, v.choice, p.affiliation, v.affected from rcs_votes v join rcs_profiles p on p.id = v.voter_id where v.proposal_id = $1 and v.round = $2 and p.deleted_at is null`, [proposalId, round],
  );
  const objections = await c.query<{ id: string; answered: boolean }>(
    `select o.id, exists (select 1 from rcs_proposal_comments r where r.responds_to = o.id and r.kind = 'response') answered
       from rcs_proposal_comments o where o.proposal_id = $1 and o.kind = 'objection'`, [proposalId],
  );
  const appeals = await c.query<{ n: number }>(`select count(*)::int n from rcs_rule_appeals where proposal_id = $1 and status = 'open'`, [proposalId]);
  return { now: new Date(), windowEndsAt, members: members.rows[0].n, votes: votes.rows, proposer, objections: objections.rows, openAppeals: appeals.rows[0].n };
}

/**
 * Any member may ask for a tally once the window has closed. Round 1 → trial (or rejected).
 * Round 2, after the trial → adopted (or reverted). The outcome and every check are recorded.
 */
export async function tally(meId: string, userId: string, proposalId: string) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string; kind: string; target_code: string; title: string; proposed_body: string | null; proposer_id: string | null; status: string; deliberation_ends_at: Date; trial_until: Date | null; decision_record: unknown[] }>(
      `select * from rcs_proposals where id = $1 for update`, [proposalId],
    );
    const p = rows[0];
    if (!p) throw new ApiError(404, "not_found");
    const round = p.status === "deliberation" ? 1 : p.status === "trial" ? 2 : 0;
    if (!round) throw new ApiError(409, "proposal_closed");
    const windowEndsAt = round === 1 ? p.deliberation_ends_at : p.trial_until!;
    if (new Date() < windowEndsAt) throw new ApiError(409, "window_open", undefined, { windowEndsAt: windowEndsAt.toISOString() });
    const checks = legitimacyChecks(await tallyInput(c, proposalId, round, windowEndsAt, p.proposer_id));
    const passed = checks.every((x) => x.passed);
    const minority = await c.query(`select id, body from rcs_proposal_comments where proposal_id = $1 and kind in ('minority_opinion','objection')`, [proposalId]);
    const entry = { round, at: new Date().toISOString(), triggeredBy: meId, passed, checks, minorityOpinionsKept: minority.rowCount };
    const log = [...(p.decision_record as unknown[]), entry];
    let status: string;
    if (round === 1) {
      status = passed ? "trial" : "rejected";
      if (passed) {
        const ver = await c.query<{ v: number }>(`select coalesce(max(version), 0) + 1 v from rcs_rule_versions where code = $1`, [p.target_code]);
        const trialUntil = new Date(Date.now() + days(PARAMS.trialDays));
        // The trial version carries the earlier version's parameters with the proposed changes on top.
        const prev = await c.query<{ params: Record<string, number> }>(`select params from rcs_rule_versions where code = $1 and status = 'active' order by version desc limit 1`, [p.target_code]);
        const params = p.kind === "retire" ? {} : { ...(prev.rows[0]?.params ?? {}), ...((p as unknown as { proposed_params: Record<string, number> }).proposed_params ?? {}) };
        const rv = await c.query<{ id: string }>(
          `insert into rcs_rule_versions (code, version, title, body, status, proposal_id, review_at, expires_at, params) values ($1,$2,$3,$4,'trial',$5,$6,$6,$7) returning id`,
          [p.target_code, ver.rows[0].v, p.title, p.kind === "retire" ? null : p.proposed_body, p.id, trialUntil, JSON.stringify(params)],
        );
        await record(c, "rule_version", rv.rows[0].id);
        await c.query(`update rcs_proposals set trial_until = $2 where id = $1`, [p.id, trialUntil]);
      }
    } else {
      status = passed ? "adopted" : "reverted";
      if (passed) {
        // The trial version becomes the rule; earlier versions are superseded (or the rule is retired).
        await c.query(`update rcs_rule_versions set status = 'superseded' where code = $1 and status = 'active'`, [p.target_code]);
        await c.query(
          `update rcs_rule_versions set status = $2, review_at = now() + ($3 || ' days')::interval, expires_at = now() + ($4 || ' days')::interval
            where proposal_id = $1 and status = 'trial'`,
          [p.id, p.kind === "retire" ? "retired" : "active", String(PARAMS.adoptedReviewDays), String(PARAMS.adoptedExpiryDays)],
        );
      } else {
        await c.query(`update rcs_rule_versions set status = 'reverted' where proposal_id = $1 and status = 'trial'`, [p.id]);
      }
    }
    await c.query(`update rcs_proposals set status = $2, decision_record = $3 where id = $1`, [p.id, status, JSON.stringify(log)]);
    await audit({ actorId: userId, orgId: null, action: "rcs.proposal.tally", targetType: "rcs_proposal", targetId: p.id, detail: { round, passed, status } }, c);
    return { status, round, passed, checks };
  });
}

export async function withdrawProposal(meId: string, userId: string, proposalId: string) {
  return tx(async (c) => {
    const r = await c.query(`update rcs_proposals set status = 'withdrawn' where id = $1 and proposer_id = $2 and status in ('deliberation','trial') returning id, status`, [proposalId, meId]);
    if (!r.rowCount) throw new ApiError(404, "not_found");
    await c.query(`update rcs_rule_versions set status = 'reverted' where proposal_id = $1 and status = 'trial'`, [proposalId]);
    await audit({ actorId: userId, orgId: null, action: "rcs.proposal.withdraw", targetType: "rcs_proposal", targetId: proposalId }, c);
  });
}

export async function appeal(meId: string, userId: string, proposalId: string, grounds: string) {
  const p = await q1<{ status: string }>(`select status from rcs_proposals where id = $1`, [proposalId]);
  if (!p) throw new ApiError(404, "not_found");
  if (!["deliberation", "trial", "adopted", "rejected"].includes(p.status)) throw new ApiError(409, "not_appealable");
  const { 0: row } = await q<{ id: string }>(`insert into rcs_rule_appeals (proposal_id, appellant_id, grounds) values ($1,$2,$3) returning id`, [proposalId, meId, grounds]);
  await audit({ actorId: userId, orgId: null, action: "rcs.appeal.create", targetType: "rcs_proposal", targetId: proposalId });
  return row;
}

/**
 * Appeals are decided by a member who is neither the appellant nor the proposer.
 * An upheld appeal against a trial or adopted change reverts it; an upheld appeal against a rejection reopens deliberation.
 */
export async function resolveAppeal(meId: string, userId: string, appealId: string, r: In<typeof ResolveSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string; proposal_id: string; appellant_id: string | null; status: string; proposer_id: string | null; p_status: string }>(
      `select a.id, a.proposal_id, a.appellant_id, a.status, p.proposer_id, p.status p_status from rcs_rule_appeals a join rcs_proposals p on p.id = a.proposal_id where a.id = $1 for update of a`, [appealId],
    );
    const a = rows[0];
    if (!a) throw new ApiError(404, "not_found");
    if (a.status !== "open") throw new ApiError(409, "already_resolved");
    if (meId === a.appellant_id || meId === a.proposer_id) throw new ApiError(422, "resolver_not_independent");
    await c.query(`update rcs_rule_appeals set status = $2, resolution = $3, resolved_by = $4, resolved_at = now() where id = $1`, [appealId, r.decision, r.resolution, meId]);
    if (r.decision === "upheld") {
      if (a.p_status === "trial" || a.p_status === "adopted") {
        await c.query(`update rcs_rule_versions set status = 'reverted' where proposal_id = $1 and status in ('trial','active','retired')`, [a.proposal_id]);
        // Restore the most recent superseded version if the adopted change had replaced it.
        if (a.p_status === "adopted") {
          await c.query(`update rcs_rule_versions set status = 'active' where id = (
              select v.id from rcs_rule_versions v join rcs_proposals p on p.target_code = v.code where p.id = $1 and v.status = 'superseded' order by v.version desc limit 1)`, [a.proposal_id]);
        }
        await c.query(`update rcs_proposals set status = 'reverted' where id = $1`, [a.proposal_id]);
      } else if (a.p_status === "rejected") {
        await c.query(`update rcs_proposals set status = 'deliberation', deliberation_ends_at = now() + ($2 || ' days')::interval where id = $1`, [a.proposal_id, String(PARAMS.deliberationDays)]);
      }
    }
    await audit({ actorId: userId, orgId: null, action: "rcs.appeal.resolve", targetType: "rcs_appeal", targetId: appealId, detail: { decision: r.decision } }, c);
  });
}
