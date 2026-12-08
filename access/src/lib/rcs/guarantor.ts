import "server-only";
import type { z } from "zod";
import { q, q1 } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { AcknowledgeSchema, GuarantorActivitySchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Guarantor protection (Phase 2.1). The person who stands behind someone else carries a cost too. What a
 * guarantor gives is recorded separately and by the guarantor: time, non-monetary resources,
 * verification work, what they answer for, whether they can step back, and when they rest and return.
 *
 * Rules
 * - Nobody is asked by name to guarantee, and a member's credit states are never used to require or
 *   expect a pledge: requests are open, pledging is voluntary, declining leaves no record.
 * - A guarantor can always step back with notice (the notice protects the beneficiary, not the
 *   institution) and can rest; a resting guarantor's return is not conditional on anything.
 * - Sustained unacknowledged guarantee work is the condition under which guaranteeing turns into
 *   unrecognised labour (Ghost-Workerization, return and recognition deficits). It is shown privately
 *   to the guarantor, never to others and never as a judgement of the beneficiary.
 */

export const GHOST_SIGNAL = { windowDays: 90, minHours: 20, unacknowledgedShare: 0.8 };

type Activity = { hours: number | string; verification_tasks: number; resource_units: number | string | null; resources: string | null; period_start: string | Date; period_end: string | Date; acknowledged_at: string | Date | null };
type Pledge = { id: string; status: string; withdraw_effective_at: string | Date | null; commitment: string; scope: string; guarantee_status: string; expires_at: string | Date; notice_days: number };

/** Pure: the guarantor's burden, each part on its own. No total, no score. */
export function burdenSummary(acts: Activity[], pledges: Pledge[], resting: string | Date | null, holdsPlace: boolean, now = new Date()) {
  const since = new Date(now.getTime() - GHOST_SIGNAL.windowDays * 86_400_000);
  const recent = acts.filter((a) => new Date(a.period_end) >= since);
  const h = (xs: Activity[]) => xs.reduce((s, a) => s + Number(a.hours), 0);
  const live = pledges.filter((p) => p.status !== "withdrawn" && p.guarantee_status === "open" && new Date(p.expires_at) > now);
  const recentHours = h(recent), unack = h(recent.filter((a) => !a.acknowledged_at));
  const ghostSignal = recentHours >= GHOST_SIGNAL.minHours && unack / recentHours >= GHOST_SIGNAL.unacknowledgedShare && !holdsPlace;
  return {
    activePledges: live.length,
    hours: { total: h(acts), lastWindow: recentHours, unacknowledgedLastWindow: unack, windowDays: GHOST_SIGNAL.windowDays },
    resources: { entries: acts.filter((a) => a.resources).length, units: acts.reduce((s, a) => s + Number(a.resource_units ?? 0), 0) },
    verificationTasks: acts.reduce((s, a) => s + a.verification_tasks, 0),
    liabilities: live.map((p) => ({ pledgeId: p.id, commitment: p.commitment, scope: p.scope, until: p.expires_at })),
    withdrawal: live.map((p) => ({ pledgeId: p.id, possible: p.status === "active", noticeDays: p.notice_days, effectiveAt: p.withdraw_effective_at })),
    resting: resting && new Date(resting) > now ? { until: resting, returnAvailable: true } : null,
    ghostSignal,
  };
}

async function ownPledge(meId: string, pledgeId: string) {
  const p = await q1<{ id: string; guarantor_id: string; beneficiary_id: string }>(
    `select pl.id, pl.guarantor_id, g.beneficiary_id from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id where pl.id = $1`, [pledgeId]);
  if (!p || (p.guarantor_id !== meId && p.beneficiary_id !== meId)) throw new ApiError(404, "not_found");
  return p;
}

export async function logActivity(meId: string, userId: string, pledgeId: string, a: In<typeof GuarantorActivitySchema>) {
  const p = await ownPledge(meId, pledgeId);
  if (p.guarantor_id !== meId) throw new ApiError(403, "guarantor_only");
  const r = await q<{ id: string }>(
    `insert into rcs_guarantor_activity (pledge_id, guarantor_id, period_start, period_end, hours, resources, resource_units, verification_tasks, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [pledgeId, meId, a.periodStart, a.periodEnd, a.hours, a.resources, a.resourceUnits, a.verificationTasks, a.note]);
  await audit({ actorId: userId, orgId: null, action: "rcs.guarantor.activity", targetType: "rcs_guarantee_pledge", targetId: pledgeId });
  return r[0];
}

/** The beneficiary acknowledges a guarantor's recorded work. Acknowledgement is recognition, not payment. */
export async function acknowledge(meId: string, userId: string, activityId: string, a: In<typeof AcknowledgeSchema>) {
  const r = await q<{ id: string }>(
    `update rcs_guarantor_activity ga set acknowledged_at = now(), acknowledged_note = $3
       from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id
      where ga.id = $1 and pl.id = ga.pledge_id and g.beneficiary_id = $2 and ga.acknowledged_at is null returning ga.id`, [activityId, meId, a.note]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.guarantor.acknowledge", targetType: "rcs_guarantor_activity", targetId: activityId });
}

/** Rest for some days (0 ends a rest). Resting guarantors are not shown open requests and cannot be counted on. */
export async function setRest(meId: string, userId: string, days: number) {
  await q(`update rcs_profiles set guarantor_resting_until = case when $2::int = 0 then null else now() + ($2 || ' days')::interval end where id = $1`, [meId, days]);
  await audit({ actorId: userId, orgId: null, action: days ? "rcs.guarantor.rest" : "rcs.guarantor.return", targetType: "rcs_profile", targetId: meId });
}

export async function restingUntil(meId: string): Promise<Date | null> {
  const r = await q1<{ until: Date | null }>(`select guarantor_resting_until until from rcs_profiles where id = $1`, [meId]);
  return r?.until && r.until > new Date() ? r.until : null;
}

export async function myBurden(meId: string) {
  const [acts, pledges, rest, holds] = await Promise.all([
    q<Activity & { id: string; pledge_id: string; note: string | null; acknowledged_note: string | null }>(
      `select id, pledge_id, period_start, period_end, hours, resources, resource_units, verification_tasks, note, acknowledged_at, acknowledged_note from rcs_guarantor_activity where guarantor_id = $1 order by period_start desc`, [meId]),
    q<Pledge>(`select pl.id, pl.status, pl.withdraw_effective_at, pl.commitment, g.scope, g.status guarantee_status, g.expires_at,
                      coalesce((g.params_snapshot->>'pledgeWithdrawalNoticeDays')::int, 30) notice_days
                 from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id where pl.guarantor_id = $1`, [meId]),
    restingUntil(meId),
    q1(`select 1 from rcs_participations where profile_id = $1 and status in ('active','reserved','paused')`, [meId]),
  ]);
  return { summary: burdenSummary(acts, pledges, rest, !!holds), activity: acts };
}

/** Activity recorded by the guarantors of a guarantee: visible to the beneficiary and to each guarantor for their own entries. */
export async function activityFor(meId: string, guaranteeId: string) {
  return q(`select ga.id, ga.pledge_id, pr.handle guarantor_handle, ga.period_start, ga.period_end, ga.hours, ga.resources, ga.resource_units, ga.verification_tasks, ga.acknowledged_at
              from rcs_guarantor_activity ga join rcs_guarantee_pledges pl on pl.id = ga.pledge_id join rcs_guarantees g on g.id = pl.guarantee_id
              join rcs_profiles pr on pr.id = ga.guarantor_id
             where g.id = $1 and (g.beneficiary_id = $2 or ga.guarantor_id = $2) order by ga.period_start desc`, [guaranteeId, meId]);
}
