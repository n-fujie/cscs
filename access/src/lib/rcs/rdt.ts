import "server-only";
import type { z } from "zod";
import { q, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { RDT_AXES } from "./constants";
import { record } from "./ledger";
import type { RdtSchema } from "./validation";
import { evaluateThreshold, type Disposition } from "@/lib/constitution/core";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Researcher Discard Threshold (RDT), following CSCS Book VII §4 (7 Dec 2026):
 *   T technical retention after matched withdrawal   → technical_substitutability
 *   E comparative economic advantage of substitution → economic_incentive (the economic RDT concerns E alone)
 *   I operative institutional authority               → institutional_authority
 *   D durability                                      → durability
 *   X observed exclusion                              → actual_exclusion (recorded independently)
 * Feasibility is the conjunction T ∧ E ∧ I ∧ D. Neither feasibility nor any single register establishes
 * that exclusion happened, and an observed exclusion does not establish feasibility. Not observed is not
 * a negative finding. The common evaluation lives in src/lib/constitution/core.ts (shared with WDT and CDT).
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

const LETTER: Record<string, string> = { technical_substitutability: "T", economic_incentive: "E", institutional_authority: "I", durability: "D", actual_exclusion: "X" };

/** Pure: the personal log read through the common threshold interface. */
export function rdtThreshold(obs: Obs[]) {
  return evaluateThreshold("RDT", "local", obs.map((o) => ({ register: LETTER[o.axis] ?? o.axis, disposition: o.status as Disposition, created_at: o.created_at })));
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
    threshold: rdtThreshold(obs),
    observations: obs,
    preserved: {
      viaGuarantee: preserved.filter((p) => p.path === "guarantee"),
      viaAssistance: preserved.filter((p) => p.path === "assistance"),
      resumedAfterPause: preserved.filter((p) => p.resumed),
      byCriteria: preserved.filter((p) => p.path === "eligibility"),
    },
    ruleChanges,
    note: "The registers are separate. Feasibility needs T, E, I and D together; even then it does not mean exclusion happened, and exclusion (X) is recorded on its own. Opportunities kept open are listed beside the registers, not subtracted from them.",
  };
}
