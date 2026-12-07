import "server-only";
import { q, tx } from "@/lib/db";
import { fromSnapshot } from "./params";
import { summarise } from "./verification";

/**
 * Individual measurements kept with subject, method, period and basis. They are computed from the
 * record (not typed in by anyone), stored as dated snapshots, and never combined with each other or
 * across people. A zero denominator gives "not measured", not zero.
 */

export type Measurement = {
  metric: string; numerator: number | null; denominator: number | null; value: number | null; unit: string;
  periodStart: string; periodEnd: string; method: string; basis: string[];
};

export function ratio(n: number, d: number): number | null {
  return d > 0 ? Math.round((n / d) * 1000) / 1000 : null;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export async function computeMeasurements(profileId: string, periodDays = 3 * 365, now = new Date()): Promise<Measurement[]> {
  const start = new Date(now.getTime() - periodDays * 86_400_000);
  const P = [profileId, start, now];
  const period = { periodStart: start.toISOString(), periodEnd: now.toISOString() };

  const reqs = await q<{ id: string; params_snapshot: unknown }>(
    `select vr.id, vr.params_snapshot from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id
      where w.owner_id = $1 and vr.kind = 'reproduction' and vr.created_at between $2 and $3`, P);
  const vs = reqs.length ? await q<{ request_id: string; outcome: string; independent: boolean; status: string; affiliation: string | null; verifier_id: string | null }>(
    `select v.request_id, v.outcome, v.independent, v.status, p.affiliation, v.verifier_id from rcs_verifications v left join rcs_profiles p on p.id = v.verifier_id where v.request_id = any($1)`,
    [reqs.map((r) => r.id)]) : [];
  const assessed = reqs.filter((r) => vs.some((v) => v.request_id === r.id && v.independent && v.status === "active"));
  const supported = assessed.filter((r) => summarise(vs.filter((v) => v.request_id === r.id), fromSnapshot(r.params_snapshot)).state === "supported");

  const given = await q<{ id: string; independent: boolean; status: string }>(
    `select id, independent, status from rcs_verifications where verifier_id = $1 and created_at between $2 and $3`, P);
  const ce = await q<{ id: string; d: number }>(
    `select vr.id, extract(epoch from vr.owner_responded_at - vr.created_at)::float / 86400 d from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id
      where w.owner_id = $1 and vr.kind = 'counterevidence' and vr.owner_responded_at is not null and vr.created_at between $2 and $3`, P);
  const confirmed = await q<{ id: string }>(
    `select id from rcs_contributions where contributor_profile_id = $1 and status = 'confirmed' and confirmed_at between $2 and $3`, P);

  const indep = given.filter((v) => v.independent && v.status !== "withdrawn");
  const excluded = given.filter((v) => v.status === "excluded");
  const med = median(ce.map((r) => r.d));
  return [
    { metric: "reproduction_support_ratio", numerator: supported.length, denominator: assessed.length, value: ratio(supported.length, assessed.length), unit: "ratio",
      method: "Reproduction requests on this researcher's works that independent verifiers supported, divided by those that received at least one independent verification. Requests nobody has checked are not in the denominator.",
      basis: assessed.map((r) => r.id), ...period },
    { metric: "independent_verifications_given", numerator: indep.length, denominator: null, value: indep.length, unit: "count",
      method: "Verifications of others' work by this researcher that met the independence rules and were not withdrawn.", basis: indep.map((v) => v.id), ...period },
    { metric: "verification_exclusion_ratio", numerator: excluded.length, denominator: given.length, value: ratio(excluded.length, given.length), unit: "ratio",
      method: "This researcher's verifications excluded after an upheld objection, divided by all verifications they submitted. An error measure for the verifier, not a judgement of the person.",
      basis: excluded.map((v) => v.id), ...period },
    { metric: "counterevidence_median_response_days", numerator: null, denominator: ce.length, value: med === null ? null : Math.round(med * 10) / 10, unit: "days",
      method: "Median days from a counterevidence request on this researcher's works to their response. Unanswered requests are not included; see the credit state for those.",
      basis: ce.map((r) => r.id), ...period },
    { metric: "confirmed_contributions", numerator: confirmed.length, denominator: null, value: confirmed.length, unit: "count",
      method: "Contributions by this researcher confirmed by another party in the period.", basis: confirmed.map((r) => r.id), ...period },
  ];
}

/** Stores a dated snapshot so that changes over time stay visible. */
export async function snapshotMeasurements(profileId: string) {
  const ms = await computeMeasurements(profileId);
  await tx(async (c) => {
    for (const m of ms) {
      await c.query(
        `insert into rcs_measurements (subject_type, subject_id, metric, numerator, denominator, value, unit, period_start, period_end, method, basis)
         values ('profile',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [profileId, m.metric, m.numerator, m.denominator, m.value, m.unit, m.periodStart, m.periodEnd, m.method, JSON.stringify(m.basis)]);
    }
  });
  return ms;
}

export async function measurementHistory(profileId: string) {
  return q(`select metric, numerator, denominator, value, unit, period_start, period_end, method, computed_at from rcs_measurements
             where subject_type = 'profile' and subject_id = $1 order by computed_at desc, metric limit 200`, [profileId]);
}
