import "server-only";
import type { z } from "zod";
import { q, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { RDT_AXES } from "./constants";
import { record } from "./ledger";
import type { RdtSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Researcher Discard Threshold (RDT). Three axes, each recorded and read on its own:
 *   1. technical substitutability — could AI or automation do this researcher's tasks?
 *   2. economic incentive for discard — would an institution gain by dropping them?
 *   3. actual institutional exclusion — was support or access in fact withdrawn (a dated, documented event)?
 * The first two never establish the third. There is no combined threshold value.
 *
 * Source note: the pa.lab CSCS model defines RDT records as documented points at which support or
 * access was withdrawn, with stated reasons. The three-axis split comes from the Phase 2 directive;
 * no standalone RDT paper was available (see docs/RCS.md §1).
 *
 * Only the researcher concerned records observations about themselves, and they are private unless
 * the researcher shares them with members.
 */

export type Obs = { axis: string; status: string; evidence_level: string; occurred_at: Date | string | null; created_at: Date | string };

/** Pure: the latest observation per axis. No axis reads another. */
export function rdtAxes(obs: Obs[]) {
  const out: Record<string, { status: string; level: string | null; observations: number; exclusionEstablished?: boolean }> = {};
  for (const axis of RDT_AXES) {
    const xs = obs.filter((o) => o.axis === axis).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const last = xs[xs.length - 1];
    out[axis] = { status: last?.status ?? "not_observed", level: last?.evidence_level ?? null, observations: xs.length };
  }
  const ex = obs.filter((o) => o.axis === "actual_exclusion");
  const lastEx = ex.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[ex.length - 1];
  out.actual_exclusion.exclusionEstablished = !!lastEx && lastEx.status === "supported" && lastEx.evidence_level === "A_documented" && !!lastEx.occurred_at;
  return out;
}

export async function addObservation(meId: string, userId: string, o: In<typeof RdtSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_rdt_observations (subject_id, axis, context, institution, status, evidence_level, description, stated_reason, occurred_at, recorded_by, visibility)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$1,$10) returning id`,
      [meId, o.axis, o.context, o.institution, o.status, o.evidenceLevel, o.description, o.statedReason, o.occurredAt, o.visibility]);
    await record(c, "rdt_observation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.rdt.add", targetType: "rcs_rdt", targetId: rows[0].id, detail: { axis: o.axis } }, c);
    return rows[0];
  });
}

/**
 * The researcher's RDT axes next to what was kept open for them: places held through a guarantee or
 * human assistance, paused places that were resumed, and rule changes adopted on opportunity or
 * guarantee rules. Shown side by side; never netted against each other.
 */
export async function rdtView(meId: string, subjectId: string) {
  if (meId !== subjectId) {
    const shared = await q(`select 1 from rcs_rdt_observations where subject_id = $1 and visibility = 'members' limit 1`, [subjectId]);
    if (!shared.length) throw new ApiError(404, "not_found");
  }
  const obs = await q<Obs & { id: string; context: string; institution: string | null; description: string; stated_reason: string | null; visibility: string }>(
    `select id, axis, context, institution, status, evidence_level, description, stated_reason, occurred_at, visibility, created_at from rcs_rdt_observations
      where subject_id = $1 and ($2 or visibility = 'members') order by created_at`, [subjectId, meId === subjectId]);
  const preserved = await q<{ id: string; title: string; path: string; status: string; resumed: boolean }>(
    `select pa.id, o.title, pa.path, pa.status,
            exists (select 1 from rcs_participation_events e where e.participation_id = pa.id and e.from_status in ('paused','pause_lapsed') and e.to_status = 'active') resumed
       from rcs_participations pa join rcs_opportunities o on o.id = pa.opportunity_id where pa.profile_id = $1`, [subjectId]);
  const ruleChanges = await q<{ code: string; version: number; status: string; effective_from: Date }>(
    `select code, version, status, effective_from from rcs_rule_versions where code in ('OPP-1','GUAR-1') and founding = false and status in ('trial','active') order by effective_from desc`);
  return {
    axes: rdtAxes(obs),
    observations: obs,
    preserved: {
      viaGuarantee: preserved.filter((p) => p.path === "guarantee"),
      viaAssistance: preserved.filter((p) => p.path === "assistance"),
      resumedAfterPause: preserved.filter((p) => p.resumed),
      byCriteria: preserved.filter((p) => p.path === "eligibility"),
    },
    ruleChanges,
    note: "The three axes are separate. Technical substitutability or an economic incentive does not mean exclusion happened. Opportunities kept open are listed beside the axes, not subtracted from them.",
  };
}
