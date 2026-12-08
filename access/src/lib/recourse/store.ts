import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { accessProblems, accessReading, funnel, transactionView, type AccessEvent, type AccessStage } from "./core";
import type { AccessEventSchema, ExitSchema, FundingSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
type EvRow = { id: string; stage: AccessStage; occurred_on: string; evidence: string | null; note: string | null; recorded_by_name: string | null; created_at: string };

async function caseRow(orgId: string, caseId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(caseId)) throw new ApiError(404, "case_not_found");
  const c = await q1<{ id: string; route: string; data_kind: string }>(`select id, route, data_kind from cases where org_id = $1 and id = $2`, [orgId, caseId]);
  if (!c) throw new ApiError(404, "case_not_found");
  return c;
}

export async function listAccess(orgId: string, caseId: string) {
  const c = await caseRow(orgId, caseId);
  const events = await q<EvRow>(
    `select e.id, e.stage, to_char(e.occurred_on,'YYYY-MM-DD') occurred_on, e.evidence, e.note, u.display_name recorded_by_name, e.created_at
       from case_access_events e left join users u on u.id = e.recorded_by
      where e.org_id = $1 and e.case_id = $2 order by e.occurred_on, e.created_at`, [orgId, caseId]);
  const evs = events as unknown as AccessEvent[];
  return { route: c.route, events, reading: accessReading(evs), transaction: transactionView(evs) };
}

/**
 * Records one state with its date and, for contract, possession and continuity, independent evidence.
 * Possession and continuity are mirrored to the case's move-in and retention fields in the same transaction.
 */
export async function recordAccess(orgId: string, userId: string, caseId: string, e: In<typeof AccessEventSchema>) {
  await caseRow(orgId, caseId);
  return tx(async (c) => {
    await c.query(`select 1 from cases where id = $1 for update`, [caseId]);
    const { rows } = await c.query<AccessEvent>(`select stage, to_char(occurred_on,'YYYY-MM-DD') occurred_on from case_access_events where case_id = $1`, [caseId]);
    const problems = accessProblems(rows, { stage: e.stage, occurred_on: e.occurredOn, evidence: e.evidence });
    if (problems.length) throw new ApiError(422, problems[0], undefined, { problems });
    const ins = await c.query<{ id: string }>(
      `insert into case_access_events (case_id, org_id, stage, occurred_on, evidence, note, recorded_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [caseId, orgId, e.stage, e.occurredOn, e.evidence, e.note, userId]);
    if (e.stage === "moved_in") await c.query(`update cases set moved_in_on = coalesce(moved_in_on, $2::date), version = version + 1, updated_at = now() where id = $1`, [caseId, e.occurredOn]);
    if (e.stage === "retained_30") await c.query(`update cases set retained_30 = 'yes', version = version + 1, updated_at = now() where id = $1`, [caseId]);
    if (e.stage === "retained_90") await c.query(`update cases set retained_90 = 'yes', version = version + 1, updated_at = now() where id = $1`, [caseId]);
    await c.query(`insert into case_events (case_id, org_id, kind, note, actor_user_id) values ($1,$2,'access',$3,$4)`, [caseId, orgId, e.stage, userId]);
    await audit({ actorId: userId, orgId, action: "case.access", targetType: "case", targetId: caseId, detail: { stage: e.stage } }, c);
    return { id: ins.rows[0].id, reading: accessReading([...rows, { stage: e.stage, occurred_on: e.occurredOn }]) };
  });
}

export async function setRoute(orgId: string, userId: string, caseId: string, route: "platform" | "staffed") {
  await caseRow(orgId, caseId);
  await q(`update cases set route = $3, version = version + 1, updated_at = now() where org_id = $1 and id = $2`, [orgId, caseId, route]);
  await audit({ actorId: userId, orgId, action: "case.route", targetType: "case", targetId: caseId, detail: { route } });
}

/** Funnel per route. Counts only; the comparison is descriptive unless cases were assigned to routes in a matched way. */
export async function orgFunnel(orgId: string) {
  const rows = await q<{ case_id: string; route: string; stage: AccessStage | null; occurred_on: string | null }>(
    `select c.id case_id, c.route, e.stage, to_char(e.occurred_on,'YYYY-MM-DD') occurred_on
       from cases c left join case_access_events e on e.case_id = c.id where c.org_id = $1`, [orgId]);
  const byCase = new Map<string, { route: string; events: AccessEvent[] }>();
  for (const r of rows) {
    const x = byCase.get(r.case_id) ?? { route: r.route, events: [] };
    if (r.stage) x.events.push({ stage: r.stage, occurred_on: r.occurred_on! });
    byCase.set(r.case_id, x);
  }
  const all = [...byCase.values()];
  return {
    all: funnel(all.map((x) => x.events)),
    platform: funnel(all.filter((x) => x.route === "platform").map((x) => x.events)),
    staffed: funnel(all.filter((x) => x.route === "staffed").map((x) => x.events)),
  };
}

// ---------- guarantor liquidity, sponsor exit and run-off ----------

async function guarantorRow(orgId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "guarantor_not_found");
  const g = await q1<{ id: string; exited_at: string | null }>(`select id, exited_at from guarantors where org_id = $1 and id = $2`, [orgId, id]);
  if (!g) throw new ApiError(404, "guarantor_not_found");
  return g;
}

export async function addFunding(orgId: string, userId: string, guarantorId: string, f: In<typeof FundingSchema>) {
  const g = await guarantorRow(orgId, guarantorId);
  if (g.exited_at) throw new ApiError(409, "sponsor_exited");
  if (f.kind === "opening" && (await q1(`select 1 from guarantor_funding where guarantor_id = $1 and kind = 'opening'`, [guarantorId]))) throw new ApiError(409, "opening_exists");
  const row = await q1<{ id: string }>(`insert into guarantor_funding (org_id, guarantor_id, kind, amount_yen, created_by) values ($1,$2,$3,$4,$5) returning id`, [orgId, guarantorId, f.kind, f.amountYen, userId]);
  await audit({ actorId: userId, orgId, action: `guarantor.${f.kind}`, targetType: "guarantor", targetId: guarantorId, detail: { amountYen: f.amountYen } });
  return row!;
}

/** Sponsor exit: no new commitments from now; outstanding ones remain funded and claimable (run-off). */
export async function sponsorExit(orgId: string, userId: string, guarantorId: string, x: In<typeof ExitSchema>) {
  const g = await guarantorRow(orgId, guarantorId);
  if (g.exited_at) throw new ApiError(409, "sponsor_exited");
  await q(`update guarantors set exited_at = now(), exit_reason = $3 where org_id = $1 and id = $2`, [orgId, guarantorId, x.reason]);
  await audit({ actorId: userId, orgId, action: "guarantor.exit", targetType: "guarantor", targetId: guarantorId });
}

export type Ledger = {
  funded: boolean; opening: number; topUps: number; paidClaims: number; runOffClaims: number; liquid: number; outstanding: number; headroom: number;
  committedGross: number; released: number; denials: { headroom: number; sponsor_exit: number }; exitedAt: string | null; exitReason: string | null;
};

/** closing liquid = opening + top-ups − paid claims; unexpired caps remain reserved. */
export async function ledger(orgId: string, guarantorId: string): Promise<Ledger> {
  await guarantorRow(orgId, guarantorId);
  const r = await q1<Record<string, string | null>>(
    `select g.exited_at, g.exit_reason,
            (select coalesce(sum(amount_yen) filter (where kind='opening'),0) from guarantor_funding f where f.guarantor_id = g.id) opening,
            (select coalesce(sum(amount_yen) filter (where kind='top_up'),0) from guarantor_funding f where f.guarantor_id = g.id) top_ups,
            (select count(*) from guarantor_funding f where f.guarantor_id = g.id) funding_rows,
            (select coalesce(sum(claim_yen),0) from guarantee_allocations a where a.guarantor_id = g.id and a.status = 'claimed') paid,
            (select coalesce(sum(claim_yen),0) from guarantee_allocations a where a.guarantor_id = g.id and a.status = 'claimed' and g.exited_at is not null and a.claimed_at >= g.exited_at) run_off,
            (select coalesce(sum(amount_yen),0) from guarantee_allocations a where a.guarantor_id = g.id and a.status = 'active') outstanding,
            (select coalesce(sum(amount_yen),0) from guarantee_allocations a where a.guarantor_id = g.id) gross,
            (select coalesce(sum(amount_yen),0) from guarantee_allocations a where a.guarantor_id = g.id and a.status = 'released') released,
            (select count(*) from guarantee_denials d where d.guarantor_id = g.id and d.reason = 'headroom') d_headroom,
            (select count(*) from guarantee_denials d where d.guarantor_id = g.id and d.reason = 'sponsor_exit') d_exit
       from guarantors g where g.id = $1`, [guarantorId]);
  const n = (k: string) => Number(r![k] ?? 0);
  const liquid = n("opening") + n("top_ups") - n("paid");
  return {
    funded: n("funding_rows") > 0, opening: n("opening"), topUps: n("top_ups"), paidClaims: n("paid"), runOffClaims: n("run_off"), liquid,
    outstanding: n("outstanding"), headroom: liquid - n("outstanding"), committedGross: n("gross"), released: n("released"),
    denials: { headroom: n("d_headroom"), sponsor_exit: n("d_exit") }, exitedAt: r!.exited_at, exitReason: r!.exit_reason,
  };
}

export async function recordDenial(orgId: string, userId: string, guarantorId: string, caseId: string, reason: "headroom" | "sponsor_exit", amountYen: number) {
  await q(`insert into guarantee_denials (org_id, guarantor_id, case_id, reason, amount_yen, created_by) values ($1,$2,$3,$4,$5,$6)`, [orgId, guarantorId, caseId, reason, amountYen, userId]);
  await audit({ actorId: userId, orgId, action: "guarantee.denied", targetType: "guarantor", targetId: guarantorId, detail: { reason } });
}
