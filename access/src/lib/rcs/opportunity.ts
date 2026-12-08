import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { creditDimensions } from "./credit";
import { record } from "./ledger";
import { currentParams, guaranteeCycle, linkIssues } from "./links";
import { fromSnapshot, type Params } from "./params";
import type { CapacitySchema, GuaranteeSchema, JoinSchema, OpportunitySchema, ParticipationActionSchema, PledgeSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
const DAY = 86_400_000;

/**
 * Research Opportunity Preservation and Collective Credit Guarantee (Phase 2).
 *
 * - Formal eligibility (the stated criteria) and actual availability (open, before the deadline D,
 *   a place left, the stated access conditions) are computed and shown separately.
 * - A researcher who does not meet the criteria can still take a place through a collective guarantee
 *   or through human assistance, where the opportunity accepts them.
 * - Guarantees are non-monetary. They record who stands behind whom, for what, until when, and what
 *   happens when a guarantor steps back. No amount, fee or currency exists in the schema.
 * - Once a place is taken, a later change in credit states never removes it. Pausing keeps the place
 *   for a set time; leaving and rejoining are recorded, not penalised.
 * - Phase 2.1: holding must not turn into permanent occupation. An opportunity can limit how long an
 *   active place lasts (term); afterwards the place is free and the holder rejoins like anyone else,
 *   without priority. Places can be reserved for newcomers (members who have never held a place), the
 *   guarantee route can be capped, places can be given by a lottery whose seed and order are published,
 *   and capacity changes (resources added or removed) are recorded with a reason.
 */

// ---------- guarantees ----------

export type PledgeRow = { id: string; guarantor_id: string; guarantor_handle: string | null; affiliation: string | null; status: string; withdraw_effective_at: Date | string | null; independence_issues: string[]; commitment: string; hours_per_month: number | null; replaces_id: string | null; created_at: string };

export type GuaranteeState = "effective" | "insufficient" | "needs_replacement" | "expired" | "revoked" | "closed";

/** Pure. Pledges with independence issues are kept and shown but not counted. */
export function guaranteeState(g: { status: string; starts_at: Date | string; expires_at: Date | string }, pledges: PledgeRow[], p: Pick<Params, "guaranteeMinGuarantors" | "guaranteeMinGroups">, now = new Date()) {
  const live = (x: PledgeRow) => x.status === "active" || (x.status === "withdrawing" && x.withdraw_effective_at && new Date(x.withdraw_effective_at) > now);
  const counted = pledges.filter((x) => live(x) && x.independence_issues.length === 0);
  const afterNotice = counted.filter((x) => x.status === "active");
  const groups = (xs: PledgeRow[]) => new Set(xs.map((x) => (x.affiliation?.trim().toLowerCase() || `p:${x.guarantor_id}`))).size;
  const enough = (xs: PledgeRow[]) => xs.length >= p.guaranteeMinGuarantors && groups(xs) >= p.guaranteeMinGroups;
  let state: GuaranteeState;
  if (g.status === "revoked") state = "revoked";
  else if (g.status === "closed") state = "closed";
  else if (new Date(g.expires_at) <= now) state = "expired";
  else if (!enough(counted)) state = "insufficient";
  else if (!enough(afterNotice)) state = "needs_replacement";
  else state = "effective";
  return { state, counted: counted.length, groups: groups(counted), notCounted: pledges.filter((x) => live(x) && x.independence_issues.length > 0).length, required: { guarantors: p.guaranteeMinGuarantors, groups: p.guaranteeMinGroups } };
}

async function pledgesOf(ids: string[], c?: PoolClient): Promise<(PledgeRow & { guarantee_id: string })[]> {
  if (!ids.length) return [];
  const sql = `select pl.id, pl.guarantee_id, pl.guarantor_id, pr.handle guarantor_handle, pr.affiliation, pl.status, pl.withdraw_effective_at, pl.independence_issues,
                      pl.commitment, pl.hours_per_month, pl.replaces_id, pl.created_at
                 from rcs_guarantee_pledges pl join rcs_profiles pr on pr.id = pl.guarantor_id where pl.guarantee_id = any($1) order by pl.created_at`;
  return c ? (await c.query(sql, [ids])).rows : q(sql, [ids]);
}

export async function createGuarantee(meId: string, userId: string, g: In<typeof GuaranteeSchema>) {
  const { values } = await currentParams();
  if (g.days > values.guaranteeMaxDays) throw new ApiError(422, "guarantee_too_long", undefined, { maxDays: values.guaranteeMaxDays });
  if (g.opportunityId && !(await q1(`select 1 from rcs_opportunities where id = $1`, [g.opportunityId]))) throw new ApiError(404, "opportunity_not_found");
  // Only the beneficiary opens a guarantee request about themselves: nobody is put forward without consent.
  const { 0: row } = await q<{ id: string }>(
    `insert into rcs_guarantees (beneficiary_id, opportunity_id, kind, purpose, scope, expires_at, params_snapshot, created_by)
     values ($1,$2,$3,$4,$5, now() + ($6 || ' days')::interval, $7, $1) returning id`,
    [meId, g.opportunityId, g.kind, g.purpose, g.scope, String(g.days), JSON.stringify(values)]);
  await audit({ actorId: userId, orgId: null, action: "rcs.guarantee.create", targetType: "rcs_guarantee", targetId: row.id });
  return row;
}

export async function pledge(meId: string, userId: string, guaranteeId: string, p: In<typeof PledgeSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string; beneficiary_id: string; status: string; expires_at: Date; params_snapshot: unknown }>(
      `select id, beneficiary_id, status, expires_at, params_snapshot from rcs_guarantees where id = $1 for update`, [guaranteeId]);
    const g = rows[0];
    if (!g) throw new ApiError(404, "not_found");
    if (g.status !== "open" || g.expires_at <= new Date()) throw new ApiError(409, "guarantee_closed");
    if (g.beneficiary_id === meId) throw new ApiError(422, "self_guarantee");
    const rest = await c.query(`select 1 from rcs_profiles where id = $1 and guarantor_resting_until > now()`, [meId]);
    if (rest.rowCount) throw new ApiError(409, "guarantor_resting");
    const params = fromSnapshot(g.params_snapshot);
    // Burden concentration: one person cannot stand behind more than a few guarantees at once.
    const mine = await c.query<{ n: number }>(
      `select count(*)::int n from rcs_guarantee_pledges pl join rcs_guarantees gg on gg.id = pl.guarantee_id
        where pl.guarantor_id = $1 and pl.status <> 'withdrawn' and gg.status = 'open' and gg.expires_at > now()`, [meId]);
    if (mine.rows[0].n >= params.guarantorMaxActivePledges) throw new ApiError(409, "pledge_limit", undefined, { limit: params.guarantorMaxActivePledges });
    if (p.replacesId) {
      const r = await c.query(`update rcs_guarantee_pledges set status = 'withdrawn' where id = $1 and guarantee_id = $2 and status = 'withdrawing' returning id`, [p.replacesId, guaranteeId]);
      if (!r.rowCount) throw new ApiError(404, "nothing_to_replace");
    }
    const issues: string[] = await linkIssues(meId, g.beneficiary_id, c);
    const cyc = await guaranteeCycle(meId, g.beneficiary_id, c);
    if (cyc.reciprocal) issues.push("reciprocal_guarantee");
    if (cyc.cycle) issues.push("guarantee_cycle");
    const age = await c.query<{ d: number }>(`select extract(epoch from now() - created_at)::float / 86400 d from rcs_profiles where id = $1`, [meId]);
    if ((age.rows[0]?.d ?? 0) < params.newAccountDays) issues.push("new_account");
    const ins = await c.query<{ id: string }>(
      `insert into rcs_guarantee_pledges (guarantee_id, guarantor_id, commitment, hours_per_month, replaces_id, independence_issues) values ($1,$2,$3,$4,$5,$6) returning id`,
      [guaranteeId, meId, p.commitment, p.hoursPerMonth, p.replacesId, issues]);
    await record(c, "pledge", ins.rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.guarantee.pledge", targetType: "rcs_guarantee", targetId: guaranteeId, detail: { issues } }, c);
    return { id: ins.rows[0].id, counted: issues.length === 0, independenceIssues: issues };
  });
}

/** A guarantor steps back with notice, so the beneficiary is not dropped at once and can find a replacement. */
export async function withdrawPledge(meId: string, userId: string, pledgeId: string, reason: string) {
  const r = await q<{ guarantee_id: string }>(
    `update rcs_guarantee_pledges pl set status = 'withdrawing', withdraw_reason = $3,
            withdraw_effective_at = now() + ((coalesce((g.params_snapshot->>'pledgeWithdrawalNoticeDays')::int, 30)) || ' days')::interval
       from rcs_guarantees g where pl.id = $1 and g.id = pl.guarantee_id and pl.guarantor_id = $2 and pl.status = 'active' returning pl.guarantee_id`, [pledgeId, meId, reason]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.guarantee.pledge_withdraw", targetType: "rcs_guarantee", targetId: r[0].guarantee_id });
}

export async function revokeGuarantee(meId: string, userId: string, id: string) {
  const r = await q(`update rcs_guarantees set status = 'revoked' where id = $1 and beneficiary_id = $2 and status = 'open' returning id`, [id, meId]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.guarantee.revoke", targetType: "rcs_guarantee", targetId: id });
}

export async function listGuarantees(meId: string) {
  // Members see guarantees they are part of; open requests are listed so that others can offer support,
  // except to a member who is resting from guaranteeing.
  const gs = await q<{ id: string; beneficiary_id: string; beneficiary_handle: string | null; opportunity_id: string | null; opportunity_title: string | null; kind: string; purpose: string; scope: string; starts_at: Date; expires_at: Date; status: string; params_snapshot: unknown; created_at: string }>(
    `select g.id, g.beneficiary_id, p.handle beneficiary_handle, g.opportunity_id, o.title opportunity_title, g.kind, g.purpose, g.scope, g.starts_at, g.expires_at, g.status, g.params_snapshot, g.created_at
       from rcs_guarantees g join rcs_profiles p on p.id = g.beneficiary_id left join rcs_opportunities o on o.id = g.opportunity_id
      where g.beneficiary_id = $1
         or (g.status = 'open' and not exists (select 1 from rcs_profiles me where me.id = $1 and me.guarantor_resting_until > now()))
         or exists (select 1 from rcs_guarantee_pledges pl where pl.guarantee_id = g.id and pl.guarantor_id = $1)
      order by g.created_at desc limit 200`, [meId]);
  const pls = await pledgesOf(gs.map((g) => g.id));
  return gs.map((g) => {
    const mine = pls.filter((x) => x.guarantee_id === g.id);
    return { ...g, pledges: mine, ...guaranteeState(g, mine, fromSnapshot(g.params_snapshot)) };
  });
}

/** Burden concentration across all guarantors: who carries how many live pledges. Shown, not used to rank. */
export async function guarantorLoad() {
  return q<{ handle: string | null; live: number }>(
    `select pr.handle, count(*)::int live from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id join rcs_profiles pr on pr.id = pl.guarantor_id
      where pl.status <> 'withdrawn' and g.status = 'open' and g.expires_at > now() group by pr.handle order by live desc limit 50`);
}

async function effectiveGuaranteeFor(c: PoolClient, meId: string, guaranteeId: string, opportunityId: string) {
  const { rows } = await c.query<{ id: string; beneficiary_id: string; opportunity_id: string | null; status: string; starts_at: Date; expires_at: Date; params_snapshot: unknown }>(
    `select id, beneficiary_id, opportunity_id, status, starts_at, expires_at, params_snapshot from rcs_guarantees where id = $1`, [guaranteeId]);
  const g = rows[0];
  if (!g || g.beneficiary_id !== meId) throw new ApiError(404, "guarantee_not_found");
  if (g.opportunity_id && g.opportunity_id !== opportunityId) throw new ApiError(422, "guarantee_for_other_opportunity");
  const st = guaranteeState(g, await pledgesOf([g.id], c), fromSnapshot(g.params_snapshot));
  if (st.state !== "effective" && st.state !== "needs_replacement") throw new ApiError(422, "guarantee_not_effective", undefined, { state: st.state });
  return g;
}

// ---------- opportunities ----------

export async function createOpportunity(meId: string, userId: string, o: In<typeof OpportunitySchema>) {
  if (new Date(o.closesAt) <= new Date()) throw new ApiError(422, "closes_in_past");
  const { values } = await currentParams();
  const { 0: row } = await q<{ id: string }>(
    `insert into rcs_opportunities (kind, title, description, provider_id, provider_entity_id, capacity, required_states, accepts_guarantee, accepts_assistance, access_conditions, closes_at, params_snapshot, term_days, newcomer_places, guarantee_places, allocation)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
    [o.kind, o.title, o.description, meId, o.providerEntityId, o.capacity, JSON.stringify(o.requiredStates), o.acceptsGuarantee, o.acceptsAssistance, o.accessConditions, o.closesAt, JSON.stringify(values), o.termDays, o.newcomerPlaces, o.guaranteePlaces, o.allocation]);
  await audit({ actorId: userId, orgId: null, action: "rcs.opportunity.create", targetType: "rcs_opportunity", targetId: row.id });
  return row;
}

export async function actOnOpportunity(meId: string, userId: string, id: string, action: "pause" | "reopen" | "close" | "draw") {
  if (action === "draw") return draw(meId, userId, id);
  const to = action === "pause" ? "paused" : action === "reopen" ? "open" : "closed";
  const r = await q(`update rcs_opportunities set status = $3 where id = $1 and provider_id = $2 and status <> 'closed' returning id`, [id, meId, to]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: `rcs.opportunity.${action}`, targetType: "rcs_opportunity", targetId: id });
}

type Opp = { id: string; kind: string; title: string; description: string; provider_id: string | null; provider_handle: string | null; capacity: number; required_states: string[]; accepts_guarantee: boolean; accepts_assistance: boolean; access_conditions: string | null; opens_at: Date; closes_at: Date; status: string; params_snapshot: unknown; data_kind: string; term_days: number | null; newcomer_places: number; guarantee_places: number | null; allocation: string };
type Part = { id: string; opportunity_id: string; profile_id: string; handle: string | null; path: string; guarantee_id: string | null; status: string; hold_until: Date | null; active_until: Date | null; newcomer: boolean; created_at: Date; updated_at: Date };
type PartLike = { status: string; hold_until: Date | string | null; active_until?: Date | string | null; newcomer?: boolean; path?: string };

/** Pure: the status a participation actually has now (reservations and pauses lapse when their hold ends; a term ends). */
export function effectiveStatus(p: PartLike, now = new Date()): string {
  if ((p.status === "reserved" || p.status === "paused") && p.hold_until && new Date(p.hold_until) <= now) return p.status === "reserved" ? "reservation_lapsed" : "pause_lapsed";
  if (p.status === "active" && p.active_until && new Date(p.active_until) <= now) return "term_ended";
  return p.status;
}
const holdsPlace = (s: string) => s === "reserved" || s === "active" || s === "paused";

/**
 * Pure: actual availability, separate from whether the person meets the stated criteria. With `who`,
 * availability for that person: places reserved for newcomers are not available to others, and the
 * guarantee route stops at its cap.
 */
export function availability(
  o: Pick<Opp, "status" | "opens_at" | "closes_at" | "capacity"> & Partial<Pick<Opp, "newcomer_places" | "guarantee_places">>,
  parts: PartLike[], now = new Date(), who?: { newcomer: boolean; path?: string },
) {
  const holding = parts.filter((p) => holdsPlace(effectiveStatus(p, now)));
  const taken = holding.length;
  const reservedLeft = Math.max(0, (o.newcomer_places ?? 0) - holding.filter((p) => p.newcomer).length);
  const reasons: string[] = [];
  if (o.status !== "open") reasons.push(`opportunity is ${o.status}`);
  if (new Date(o.opens_at) > now) reasons.push("not open yet");
  if (new Date(o.closes_at) <= now) reasons.push("deadline has passed");
  if (taken >= o.capacity) reasons.push("no place left");
  else if (who && !who.newcomer && taken + reservedLeft >= o.capacity) reasons.push("remaining places are reserved for newcomers");
  if (who?.path === "guarantee" && o.guarantee_places !== null && o.guarantee_places !== undefined && holding.filter((p) => p.path === "guarantee").length >= o.guarantee_places) reasons.push("guarantee places are full");
  return { available: reasons.length === 0, placesLeft: Math.max(0, o.capacity - taken), reservedForNewcomers: reservedLeft, taken, reasons };
}

/** Pure: a lottery order anyone can recompute from the published seed and the participation ids. */
export function drawOrder(seed: string, ids: string[]): string[] {
  const key = (id: string) => createHash("sha256").update(`${seed}:${id}`).digest("hex");
  return [...ids].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

/** A newcomer has never had an active place in any opportunity. */
async function isNewcomer(c: PoolClient, meId: string) {
  const r = await c.query(`select 1 from rcs_participation_events e join rcs_participations p on p.id = e.participation_id where p.profile_id = $1 and e.to_status = 'active' limit 1`, [meId]);
  return !r.rowCount;
}

async function formalEligibility(meId: string, required: string[]) {
  if (!required.length) return { eligible: true, unmet: [] as string[] };
  const dims = await creditDimensions(meId);
  const unmet = required.filter((d) => dims.find((x) => x.dimension === d)?.state !== "established");
  return { eligible: unmet.length === 0, unmet };
}

export async function listOpportunities(meId: string) {
  const os = await q<Opp>(`select o.*, p.handle provider_handle from rcs_opportunities o left join rcs_profiles p on p.id = o.provider_id order by o.closes_at desc limit 200`);
  const parts = os.length ? await q<Part>(`select pa.*, pr.handle from rcs_participations pa join rcs_profiles pr on pr.id = pa.profile_id where pa.opportunity_id = any($1)`, [os.map((o) => o.id)]) : [];
  const newcomer = !(await q1(`select 1 from rcs_participation_events e join rcs_participations p on p.id = e.participation_id where p.profile_id = $1 and e.to_status = 'active' limit 1`, [meId]));
  const draws = os.length ? await q<{ opportunity_id: string; seed: string; places: number; order_ids: string[]; drawn_ids: string[]; at: Date }>(`select opportunity_id, seed, places, order_ids, drawn_ids, at from rcs_opportunity_draws where opportunity_id = any($1) order by at desc`, [os.map((o) => o.id)]) : [];
  const caps = os.length ? await q<{ opportunity_id: string; from_capacity: number; to_capacity: number; reason: string; at: Date }>(`select opportunity_id, from_capacity, to_capacity, reason, at from rcs_capacity_changes where opportunity_id = any($1) order by at desc`, [os.map((o) => o.id)]) : [];
  const out = [];
  for (const o of os) {
    const mine = parts.filter((p) => p.opportunity_id === o.id);
    const me = mine.find((p) => p.profile_id === meId) ?? null;
    out.push({
      ...o,
      formal: await formalEligibility(meId, o.required_states),
      actual: availability(o, mine, new Date(), { newcomer }),
      newcomer,
      draws: draws.filter((d) => d.opportunity_id === o.id),
      capacityChanges: caps.filter((d) => d.opportunity_id === o.id),
      applied: mine.filter((p) => p.status === "applied").length,
      mine: me ? { ...me, effective: effectiveStatus(me) } : null,
      // Others' participation: counts only. The provider sees handles.
      participants: o.provider_id === meId ? mine.map((p) => ({ handle: p.handle, path: p.path, status: effectiveStatus(p) })) : null,
    });
  }
  return out;
}

async function logEvent(c: PoolClient, partId: string, actor: string, from: string | null, to: string, note: string | null) {
  await c.query(`insert into rcs_participation_events (participation_id, actor_id, from_status, to_status, note) values ($1,$2,$3,$4,$5)`, [partId, actor, from, to, note]);
}

export async function join(meId: string, userId: string, opportunityId: string, j: In<typeof JoinSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<Opp>(`select o.*, null provider_handle from rcs_opportunities o where o.id = $1 for update`, [opportunityId]);
    const o = rows[0];
    if (!o) throw new ApiError(404, "not_found");
    const parts = (await c.query<Part>(`select * from rcs_participations where opportunity_id = $1`, [o.id])).rows;
    const existing = parts.find((p) => p.profile_id === meId);
    if (existing && (holdsPlace(effectiveStatus(existing)) || existing.status === "applied")) throw new ApiError(409, "already_participating");
    const newcomer = await isNewcomer(c, meId);
    const lottery = o.allocation === "lottery";
    // A lottery takes applications until the draw; places are checked when drawing.
    const av = availability(o, parts, new Date(), { newcomer, path: j.path });
    if (!av.available && !(lottery && av.reasons.every((r) => r === "no place left" || r === "remaining places are reserved for newcomers"))) throw new ApiError(409, "not_available", undefined, { reasons: av.reasons });
    let guaranteeId: string | null = null, assistedBy: string | null = null;
    if (j.path === "eligibility") {
      const f = await formalEligibility(meId, o.required_states);
      if (!f.eligible) throw new ApiError(422, "criteria_not_met", undefined, { unmet: f.unmet, otherPaths: { guarantee: o.accepts_guarantee, assistance: o.accepts_assistance } });
    } else if (j.path === "guarantee") {
      if (!o.accepts_guarantee) throw new ApiError(422, "path_not_accepted");
      if (!j.guaranteeId) throw new ApiError(400, "guarantee_required");
      guaranteeId = (await effectiveGuaranteeFor(c, meId, j.guaranteeId, o.id)).id;
    } else {
      if (!o.accepts_assistance) throw new ApiError(422, "path_not_accepted");
      if (!j.assistantHandle) throw new ApiError(400, "assistant_required");
      const a = await c.query<{ id: string }>(`select id from rcs_profiles where handle = $1 and deleted_at is null`, [j.assistantHandle]);
      if (!a.rows[0] || a.rows[0].id === meId) throw new ApiError(422, "assistant_invalid");
      assistedBy = a.rows[0].id;
    }
    const status = lottery ? "applied" : "reserved";
    const hold = lottery ? null : new Date(Date.now() + fromSnapshot(o.params_snapshot).reservationHoldDays * DAY);
    let id: string;
    if (existing) {
      // Rejoining after leaving, a lapse or the end of a term: same record, new status, history kept in events. No priority.
      await c.query(`update rcs_participations set path = $2, guarantee_id = $3, assisted_by = $4, status = $5, hold_until = $6, active_until = null, newcomer = $7, updated_at = now() where id = $1`, [existing.id, j.path, guaranteeId, assistedBy, status, hold, newcomer]);
      await logEvent(c, existing.id, meId, effectiveStatus(existing), status, "rejoined");
      id = existing.id;
    } else {
      const ins = await c.query<{ id: string }>(
        `insert into rcs_participations (opportunity_id, profile_id, path, guarantee_id, assisted_by, status, hold_until, newcomer) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [o.id, meId, j.path, guaranteeId, assistedBy, status, hold, newcomer]);
      id = ins.rows[0].id;
      await record(c, "participation", id);
      await logEvent(c, id, meId, null, status, j.path);
    }
    await audit({ actorId: userId, orgId: null, action: "rcs.opportunity.join", targetType: "rcs_opportunity", targetId: o.id, detail: { path: j.path, lottery } }, c);
    return { id, path: j.path, status, newcomer, holdUntil: hold?.toISOString() ?? null };
  });
}

const TRANSITIONS: Record<string, Record<string, string>> = {
  activate: { reserved: "active" },
  pause: { active: "paused", reserved: "paused" },
  resume: { paused: "active", pause_lapsed: "active" },
  leave: { reserved: "left", active: "left", paused: "left", pause_lapsed: "left", reservation_lapsed: "left", term_ended: "left", applied: "left", not_drawn: "left" },
  decline: { reserved: "declined" },
};

export async function actOnParticipation(meId: string, userId: string, id: string, a: In<typeof ParticipationActionSchema>) {
  if (a.action === "rejoin") throw new ApiError(400, "use_join");
  return tx(async (c) => {
    const { rows } = await c.query<Part & { capacity: number; o_status: string; opens_at: Date; closes_at: Date; params_snapshot: unknown; term_days: number | null; newcomer_places: number; guarantee_places: number | null }>(
      `select pa.*, o.capacity, o.status o_status, o.opens_at, o.closes_at, o.params_snapshot, o.term_days, o.newcomer_places, o.guarantee_places from rcs_participations pa join rcs_opportunities o on o.id = pa.opportunity_id
        where pa.id = $1 and pa.profile_id = $2 for update of pa`, [id, meId]);
    const p = rows[0];
    if (!p) throw new ApiError(404, "not_found");
    const from = effectiveStatus(p);
    const to = TRANSITIONS[a.action]?.[from];
    if (!to) throw new ApiError(409, "invalid_transition", undefined, { from, action: a.action });
    if (from === "pause_lapsed" && to === "active") {
      // The held place lapsed: resuming needs a free place, like anyone else.
      const others = (await c.query<Part>(`select * from rcs_participations where opportunity_id = $1 and id <> $2`, [p.opportunity_id, p.id])).rows;
      const av = availability({ status: p.o_status, opens_at: p.opens_at, closes_at: p.closes_at, capacity: p.capacity }, others);
      if (!av.available) throw new ApiError(409, "not_available", undefined, { reasons: av.reasons });
    }
    const hold = to === "paused" ? new Date(Date.now() + fromSnapshot(p.params_snapshot).pauseHoldDays * DAY) : null;
    // The term runs from first activation; pausing does not extend it, so a place cannot be held indefinitely.
    const activeUntil = to === "active" && !p.active_until && p.term_days ? new Date(Date.now() + p.term_days * DAY) : p.active_until;
    await c.query(`update rcs_participations set status = $2, hold_until = $3, active_until = $4, updated_at = now() where id = $1`, [id, to, hold, activeUntil]);
    await logEvent(c, id, meId, from, to, a.note ?? null);
    await audit({ actorId: userId, orgId: null, action: `rcs.participation.${a.action}`, targetType: "rcs_participation", targetId: id }, c);
    return { status: to, holdUntil: hold?.toISOString() ?? null };
  });
}

export async function participationHistory(meId: string) {
  return q(`select pa.id, pa.opportunity_id, o.title, pa.path, pa.status, pa.hold_until, pa.created_at,
                   coalesce((select json_agg(json_build_object('from', e.from_status, 'to', e.to_status, 'at', e.at, 'note', e.note) order by e.at) from rcs_participation_events e where e.participation_id = pa.id), '[]') events
              from rcs_participations pa join rcs_opportunities o on o.id = pa.opportunity_id where pa.profile_id = $1 order by pa.created_at desc`, [meId]);
}

// ---------- lottery and capacity (Phase 2.1) ----------

/**
 * The provider draws places among applications. The seed is generated here and published with the
 * order, so anyone can recompute it (drawOrder). Newcomers fill the reserved newcomer places first, in
 * draw order; the remaining places follow the same order; the guarantee cap applies. Those not drawn
 * keep a record and may apply again.
 */
async function draw(meId: string, userId: string, id: string) {
  return tx(async (c) => {
    const { rows } = await c.query<Opp>(`select o.*, null provider_handle from rcs_opportunities o where o.id = $1 and o.provider_id = $2 for update`, [id, meId]);
    const o = rows[0];
    if (!o) throw new ApiError(404, "not_found");
    if (o.allocation !== "lottery") throw new ApiError(409, "not_a_lottery");
    const parts = (await c.query<Part>(`select * from rcs_participations where opportunity_id = $1`, [id])).rows;
    const applied = parts.filter((p) => p.status === "applied");
    if (!applied.length) throw new ApiError(409, "no_applications");
    const holding = parts.filter((p) => holdsPlace(effectiveStatus(p)));
    let free = Math.max(0, o.capacity - holding.length);
    let newcomerLeft = Math.max(0, o.newcomer_places - holding.filter((p) => p.newcomer).length);
    let guaranteeLeft = o.guarantee_places === null ? Infinity : Math.max(0, o.guarantee_places - holding.filter((p) => p.path === "guarantee").length);
    const seed = randomBytes(16).toString("hex");
    const order = drawOrder(seed, applied.map((p) => p.id));
    const byId = new Map(applied.map((p) => [p.id, p]));
    const drawn: string[] = [];
    const take = (p: Part) => { drawn.push(p.id); free--; if (p.newcomer && newcomerLeft > 0) newcomerLeft--; if (p.path === "guarantee") guaranteeLeft--; };
    for (const pid of order) { const p = byId.get(pid)!; if (free > 0 && newcomerLeft > 0 && p.newcomer && (p.path !== "guarantee" || guaranteeLeft > 0)) take(p); }
    for (const pid of order) {
      const p = byId.get(pid)!;
      if (drawn.includes(pid) || free - newcomerLeft <= 0) continue;
      if (p.path === "guarantee" && guaranteeLeft <= 0) continue;
      take(p);
    }
    const hold = new Date(Date.now() + fromSnapshot(o.params_snapshot).reservationHoldDays * DAY);
    for (const p of applied) {
      const to = drawn.includes(p.id) ? "reserved" : "not_drawn";
      await c.query(`update rcs_participations set status = $2, hold_until = $3, updated_at = now() where id = $1`, [p.id, to, to === "reserved" ? hold : null]);
      await logEvent(c, p.id, meId, "applied", to, `draw ${seed.slice(0, 8)}`);
    }
    await c.query(`insert into rcs_opportunity_draws (opportunity_id, seed, places, order_ids, drawn_ids, drawn_by) values ($1,$2,$3,$4,$5,$6)`, [id, seed, drawn.length, order, drawn, meId]);
    await audit({ actorId: userId, orgId: null, action: "rcs.opportunity.draw", targetType: "rcs_opportunity", targetId: id, detail: { applied: applied.length, drawn: drawn.length } }, c);
    return { seed, order, drawn };
  });
}

/** Resources added or removed. Lowering capacity never removes a place someone already holds. */
export async function changeCapacity(meId: string, userId: string, id: string, b: In<typeof CapacitySchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<Opp>(`select o.*, null provider_handle from rcs_opportunities o where o.id = $1 and o.provider_id = $2 for update`, [id, meId]);
    const o = rows[0];
    if (!o) throw new ApiError(404, "not_found");
    const parts = (await c.query<Part>(`select * from rcs_participations where opportunity_id = $1`, [id])).rows;
    const taken = parts.filter((p) => holdsPlace(effectiveStatus(p))).length;
    if (b.capacity < taken) throw new ApiError(409, "capacity_below_taken", undefined, { taken });
    if (b.capacity < o.newcomer_places) throw new ApiError(409, "capacity_below_newcomer_places");
    await c.query(`update rcs_opportunities set capacity = $2 where id = $1`, [id, b.capacity]);
    await c.query(`insert into rcs_capacity_changes (opportunity_id, from_capacity, to_capacity, reason, changed_by) values ($1,$2,$3,$4,$5)`, [id, o.capacity, b.capacity, b.reason, meId]);
    await audit({ actorId: userId, orgId: null, action: "rcs.opportunity.capacity", targetType: "rcs_opportunity", targetId: id, detail: { from: o.capacity, to: b.capacity } }, c);
    return { from: o.capacity, to: b.capacity };
  });
}
