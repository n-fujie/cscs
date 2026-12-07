import "server-only";
import { q } from "@/lib/db";
import { DIMENSIONS, DIMENSION_SCALE, PARAMS, days } from "./constants";
import { verifyLedger } from "./ledger";
import { summarise } from "./verification";
import { fromSnapshot } from "./params";
import { currentParams } from "./links";

/**
 * Research credit as a set of separate, time-bounded states. There is deliberately no total, no
 * ranking and no number: each dimension says what it describes, on what basis, when it was measured,
 * until when it holds, what is missing, and whether the researcher disputes it.
 *
 * Nothing in the application reads these states to grant or deny participation.
 */

export type DimensionState = "established" | "partial" | "not_assessed" | "expired" | "integrity_issue" | "pending_response" | "not_measured";
export type Dimension = {
  dimension: (typeof DIMENSIONS)[number];
  scale: string;
  subject: string;
  state: DimensionState;
  basis: { type: string; id: string; label: string; at: string }[];
  measuredAt: string;
  validUntil: string | null;
  missing: string | null;
  dispute: { id: string; status: string } | null;
};

const iso = (d: Date | string) => new Date(d).toISOString();

/** Pure: a basis older than the validity window no longer establishes the state. Contributions themselves are untouched. */
export function timeState(latest: Date | null, now: Date, validityDays: number): { state: "established" | "expired" | "not_assessed"; validUntil: string | null } {
  if (!latest) return { state: "not_assessed", validUntil: null };
  const until = new Date(latest.getTime() + days(validityDays));
  return { state: until > now ? "established" : "expired", validUntil: until.toISOString() };
}

export async function creditDimensions(profileId: string, now = new Date()): Promise<Dimension[]> {
  const disputes = await q<{ id: string; dimension: string; status: string }>(
    `select distinct on (dimension) id, dimension, status from rcs_credit_disputes where profile_id = $1 order by dimension, created_at desc`, [profileId],
  );
  const disputeOf = (d: string) => disputes.find((x) => x.dimension === d) ?? null;
  const base = (d: (typeof DIMENSIONS)[number]) => ({ dimension: d, scale: DIMENSION_SCALE[d], subject: profileId, measuredAt: iso(now), dispute: disputeOf(d) });
  const out: Dimension[] = [];
  // Present descriptions use the rules in force now; past contributions are never rewritten.
  const P = (await currentParams()).values;

  // Evidence integrity: the researcher's own evidence agrees with the ledger.
  const ev = await q<{ id: string; description: string; recorded_at: Date }>(`select id, description, recorded_at from rcs_evidence where owner_id = $1 order by recorded_at`, [profileId]);
  if (!ev.length) out.push({ ...base("evidence_integrity"), state: "not_assessed", basis: [], validUntil: null, missing: "no evidence recorded" });
  else {
    const rep = await verifyLedger({ type: "evidence", ids: ev.map((e) => e.id) });
    const bad = rep.mismatches.length > 0 || !rep.chainIntact;
    out.push({ ...base("evidence_integrity"), state: bad ? "integrity_issue" : "established", validUntil: null, missing: null,
      basis: ev.map((e) => ({ type: "evidence", id: e.id, label: e.description.slice(0, 80), at: iso(e.recorded_at) })) });
  }

  // Contribution verification: a second party confirmed the contribution, or independent verifiers supported it.
  const confirmed = await q<{ id: string; description: string; confirmed_at: Date }>(
    `select id, description, confirmed_at from rcs_contributions where contributor_profile_id = $1 and status = 'confirmed' and confirmed_by is distinct from $1 order by confirmed_at desc`, [profileId],
  );
  const claimed = await q<{ n: number }>(`select count(*)::int n from rcs_contributions where contributor_profile_id = $1 and status <> 'withdrawn'`, [profileId]);
  {
    const t = timeState(confirmed[0]?.confirmed_at ?? null, now, P.dimensionValidityDays);
    const state: DimensionState = t.state === "established" && confirmed.length < (claimed[0]?.n ?? 0) ? "partial" : t.state;
    out.push({ ...base("contribution_verification"), state, validUntil: t.validUntil,
      missing: (claimed[0]?.n ?? 0) === 0 ? "no contributions recorded" : confirmed.length < (claimed[0]?.n ?? 0) ? "some contributions are not yet confirmed by another party" : null,
      basis: confirmed.map((c) => ({ type: "contribution", id: c.id, label: c.description.slice(0, 80), at: iso(c.confirmed_at) })) });
  }

  // Reproducibility: reproduction requests on the researcher's works that independent verifiers supported.
  const repro = await requestsOn(profileId, "reproduction");
  {
    const ok = repro.filter((r) => r.summary.state === "supported");
    const t = timeState(ok.length ? new Date(Math.max(...ok.map((r) => r.lastAt.getTime()))) : null, now, P.dimensionValidityDays);
    out.push({ ...base("reproducibility"), state: t.state, validUntil: t.validUntil, missing: repro.length ? (ok.length ? null : "no reproduction is supported by independent verifiers yet") : "no reproduction requested",
      basis: ok.map((r) => ({ type: "request", id: r.id, label: r.question.slice(0, 80), at: iso(r.lastAt) })) });
  }

  // Counterevidence responsiveness: the researcher answered counterevidence about their works.
  const ce = await q<{ id: string; question: string; created_at: Date; owner_responded_at: Date | null }>(
    `select vr.id, vr.question, vr.created_at, vr.owner_responded_at from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id
      where w.owner_id = $1 and vr.kind = 'counterevidence' order by vr.created_at`, [profileId],
  );
  {
    const overdue = ce.filter((r) => !r.owner_responded_at && now.getTime() - new Date(r.created_at).getTime() > days(P.counterevidenceResponseDays));
    const waiting = ce.filter((r) => !r.owner_responded_at && !overdue.includes(r));
    const answered = ce.filter((r) => r.owner_responded_at);
    const state: DimensionState = !ce.length ? "not_assessed" : overdue.length ? "partial" : waiting.length ? "pending_response" : "established";
    out.push({ ...base("counterevidence_responsiveness"), state, validUntil: null,
      missing: !ce.length ? "no counterevidence has been submitted" : overdue.length ? `${overdue.length} counterevidence request(s) unanswered after ${P.counterevidenceResponseDays} days` : null,
      basis: answered.map((r) => ({ type: "request", id: r.id, label: r.question.slice(0, 80), at: iso(r.owner_responded_at!) })) });
  }

  // Collective reliability: the researcher's own verifications of others' work, and whether any were excluded on objection.
  const mine = await q<{ id: string; status: string; independent: boolean; created_at: Date; method: string }>(
    `select id, status, independent, created_at, method from rcs_verifications where verifier_id = $1 order by created_at desc`, [profileId],
  );
  {
    const counted = mine.filter((v) => v.independent && v.status === "active");
    const excluded = mine.filter((v) => v.status === "excluded");
    const t = timeState(counted[0]?.created_at ?? null, now, P.dimensionValidityDays);
    const state: DimensionState = t.state === "established" && excluded.length ? "partial" : t.state;
    out.push({ ...base("collective_reliability"), state, validUntil: t.validUntil,
      missing: !mine.length ? "has not verified others' work" : excluded.length ? `${excluded.length} verification(s) excluded after an upheld objection` : null,
      basis: counted.map((v) => ({ type: "verification", id: v.id, label: v.method.slice(0, 80), at: iso(v.created_at) })) });
  }

  // Opportunity access: places the researcher holds or held, by any path (criteria, guarantee, assistance).
  const parts = await q<{ id: string; title: string; path: string; status: string; hold_until: Date | null; updated_at: Date }>(
    `select pa.id, o.title, pa.path, pa.status, pa.hold_until, pa.updated_at from rcs_participations pa join rcs_opportunities o on o.id = pa.opportunity_id
      where pa.profile_id = $1 order by pa.updated_at desc`, [profileId]);
  {
    const now_ = now.getTime();
    const holding = parts.filter((p) => p.status === "active" || ((p.status === "reserved" || p.status === "paused") && (!p.hold_until || new Date(p.hold_until).getTime() > now_)));
    const t = timeState(parts[0]?.updated_at ?? null, now, P.dimensionValidityDays);
    const state: DimensionState = holding.length ? "established" : t.state;
    out.push({ ...base("opportunity_access"), state, validUntil: holding.length ? null : t.validUntil,
      missing: parts.length ? (holding.length ? null : "no place currently held") : "has not taken part in a listed opportunity",
      basis: parts.map((p) => ({ type: `participation:${p.path}`, id: p.id, label: `${p.title} (${p.status})`, at: iso(p.updated_at) })) });
  }

  // Rule revision participation: any proposal, comment or vote in the window. Absence is recorded, never penalised.
  const part = await q<{ type: string; id: string; at: Date; label: string }>(
    `select 'proposal' type, id::text id, created_at at, title label from rcs_proposals where proposer_id = $1
     union all select 'comment', id::text, created_at, left(body, 80) from rcs_proposal_comments where author_id = $1
     union all select 'vote', proposal_id::text || ':' || round, created_at, 'vote' from rcs_votes where voter_id = $1
     order by at desc limit 50`, [profileId],
  );
  {
    const t = timeState(part[0]?.at ?? null, now, PARAMS.participationWindowDays);
    out.push({ ...base("rule_revision_participation"), state: t.state, validUntil: t.validUntil, missing: part.length ? null : "no participation recorded",
      basis: part.map((p) => ({ type: p.type, id: p.id, label: p.label, at: iso(p.at) })) });
  }
  return out;
}

async function requestsOn(profileId: string, kind: string) {
  const reqs = await q<{ id: string; question: string; params_snapshot: unknown }>(
    `select vr.id, vr.question, vr.params_snapshot from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id where w.owner_id = $1 and vr.kind = $2`, [profileId, kind],
  );
  if (!reqs.length) return [];
  const vs = await q<{ request_id: string; outcome: string; independent: boolean; status: string; affiliation: string | null; verifier_id: string | null; created_at: Date }>(
    `select v.request_id, v.outcome, v.independent, v.status, p.affiliation, v.verifier_id, v.created_at from rcs_verifications v left join rcs_profiles p on p.id = v.verifier_id where v.request_id = any($1)`,
    [reqs.map((r) => r.id)],
  );
  return reqs.map((r) => {
    const mine = vs.filter((v) => v.request_id === r.id);
    const lastAt = mine.length ? new Date(Math.max(...mine.map((v) => new Date(v.created_at).getTime()))) : new Date(0);
    return { ...r, summary: summarise(mine, fromSnapshot(r.params_snapshot)), lastAt };
  });
}

/** Contributions are kept whatever the state of any dimension: expiry of a state never erases a past contribution. */
export async function contributionsOf(profileId: string) {
  return q(`select c.id, c.ctype, c.description, c.status, c.created_at, c.confirmed_at, w.id work_id, w.title work_title, w.visibility
              from rcs_contributions c join rcs_works w on w.id = c.work_id where c.contributor_profile_id = $1 order by c.created_at desc`, [profileId]);
}

/** What another member sees: states, dates and counts of basis records, without record labels or ids. */
export function redactFor(dims: Dimension[]): Dimension[] {
  return dims.map((d) => ({ ...d, basis: d.basis.map((b) => ({ type: b.type, id: "", label: "", at: b.at })) }));
}
