import "server-only";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import {
  continuityReading, equivalenceGroundProblems, irosFinding, migrationGate, protectionExpiry, protectionProblems, responsibilityProblems,
  responsibilityReading, successionNext, type CapacityCheck, type MigrationInput, type ResponsibilityRecord, type SuccessionKind, type SuccessionStatus,
} from "./core";
import type { AgentSchema, PART_SCHEMAS, Part, ProtectionChangeSchema, ProtectionSchema, SuccessionSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

async function agentId(code: string, c: PoolClient) {
  const r = (await c.query<{ id: string; expired_at: Date | null }>(`select id, expired_at from ir_agents where code = $1`, [code])).rows[0];
  if (!r) throw new ApiError(404, "agent_not_found", code);
  return r;
}

export async function createAgent(meId: string, userId: string, a: In<typeof AgentSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into ir_agents (code, label, kind, description, substrate, data_kind, created_by) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (code) do nothing returning id`, [a.code, a.label, a.kind, a.description, a.substrate, a.dataKind, meId]);
    if (!rows[0]) throw new ApiError(409, "agent_code_taken");
    await audit({ actorId: userId, orgId: null, action: "iros.agent.create", targetType: "ir_agent", targetId: rows[0].id, detail: { kind: a.kind } }, c);
    return rows[0];
  });
}

export async function listAgents() {
  return q(`select id, code, label, kind, description, substrate, active_from, expired_at, expiry_reason, data_kind from ir_agents order by created_at`);
}

export async function createSuccession(meId: string, userId: string, s: In<typeof SuccessionSchema>) {
  return tx(async (c) => {
    const pre = await agentId(s.predecessor, c), suc = await agentId(s.successor, c);
    if (suc.expired_at) throw new ApiError(409, "successor_expired");
    const pe = s.predecessorEvaluator ? (await agentId(s.predecessorEvaluator, c)).id : null;
    const se = s.successorEvaluator ? (await agentId(s.successorEvaluator, c)).id : null;
    if ((s.kind === "evaluator" || s.kind === "ai_model") && (!pe || !se)) throw new ApiError(422, "evaluators_required", "An evaluator or model succession names the predecessor and successor evaluator.");
    const { rows } = await c.query<{ id: string }>(
      `insert into ir_successions (code, kind, predecessor_id, successor_id, predecessor_evaluator_id, successor_evaluator_id, scope, rule_version, data_kind, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (code) do nothing returning id`,
      [s.code, s.kind, pre.id, suc.id, pe, se, s.scope, s.ruleVersion, s.dataKind, meId]);
    if (!rows[0]) throw new ApiError(409, "succession_code_taken");
    await record(c, "ir_succession", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "iros.succession.create", targetType: "ir_succession", targetId: rows[0].id, detail: { kind: s.kind } }, c);
    return rows[0];
  });
}

export async function listSuccessions() {
  return q(`select s.id, s.code, s.kind, s.status, s.scope, s.rule_version, s.created_at, p.code predecessor, n.code successor, pe.code predecessor_evaluator, se.code successor_evaluator
              from ir_successions s join ir_agents p on p.id = s.predecessor_id join ir_agents n on n.id = s.successor_id
              left join ir_agents pe on pe.id = s.predecessor_evaluator_id left join ir_agents se on se.id = s.successor_evaluator_id
             order by s.created_at desc limit 200`);
}

type SuccRow = { id: string; code: string; kind: SuccessionKind; status: SuccessionStatus; predecessor_id: string; successor_id: string; predecessor_evaluator_id: string | null; successor_evaluator_id: string | null };

async function parts(id: string, c?: PoolClient) {
  const run = async <T,>(sql: string) => (c ? (await c.query(sql, [id])).rows : await q(sql, [id])) as T[];
  // One client cannot run queries concurrently; a pool can.
  const all = async <T extends unknown[]>(ps: (() => Promise<unknown>)[]) => (c ? await ps.reduce(async (acc, f) => [...(await acc), await f()], Promise.resolve([] as unknown[])) : await Promise.all(ps.map((f) => f()))) as T;
  const [shapes, criteria, responsibility, capacities, challenges, equivalence, declines, individuation] = await all<[
    { disposition: string }[], { coverage_gaps: string; old_pass_transfers: boolean }[], Record<string, unknown>[], Record<string, unknown>[],
    Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[]]>([
    () => run<{ disposition: string }>(`select id, shape, ms, disposition, evidence, reason, created_at from ir_shapes where succession_id = $1 order by created_at`),
    () => run<{ coverage_gaps: string; old_pass_transfers: boolean }>(`select id, old_criterion, new_criterion, reason, coverage_gaps, old_pass_transfers, evidence, created_at from ir_criteria_changes where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, relation, holder, phase, disposition, record_preserved, current_capacity, authority, evidence, reason, created_at from ir_responsibility where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, phase, capacity, holder, status, evidence, created_at from ir_capacity_checks where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, phase, kind, outcome, description, evidence, created_at from ir_challenge_tests where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, condition, status, ground, created_at from ir_equivalence where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, body, alternative_route, created_at from ir_declines where succession_id = $1 order by created_at`),
    () => run<Record<string, unknown>>(`select id, signal, joint_operation, status, finding, created_at from ir_individuation where succession_id = $1 order by created_at`),
  ]);
  return { shapes, criteria, responsibility, capacities, challenges, equivalence, declines, individuation };
}

function toResp(r: Record<string, unknown>): ResponsibilityRecord {
  return { relation: r.relation as never, holder: String(r.holder), phase: r.phase as never, disposition: r.disposition as never, recordPreserved: !!r.record_preserved, currentCapacity: r.current_capacity as never, authority: r.authority as never, evidence: r.evidence as string | null, reason: r.reason as string | null };
}

function gateInput(kind: SuccessionKind, p: Awaited<ReturnType<typeof parts>>): MigrationInput {
  // Only the latest equivalence finding per condition counts; earlier ones stay in the record.
  const latestEq = new Map<string, Record<string, unknown>>();
  for (const e of p.equivalence) latestEq.set(String(e.condition), e);
  return {
    kind,
    challenges: p.challenges.map((c) => ({ phase: c.phase as never, kind: c.kind as never, outcome: c.outcome as never })),
    criteria: p.criteria.map((c) => ({ coverageGaps: c.coverage_gaps, oldPassTransfers: c.old_pass_transfers })),
    capacities: p.capacities.map((c) => ({ phase: c.phase, capacity: c.capacity, holder: c.holder, status: c.status }) as CapacityCheck),
    equivalence: [...latestEq.values()].map((e) => ({ condition: e.condition as never, status: e.status as never, ground: e.ground as string | null })),
    shapes: p.shapes.map((s) => ({ disposition: s.disposition as never })),
    responsibility: p.responsibility.map(toResp),
    individuationOpen: p.individuation.filter((i) => i.status === "open").length,
  };
}

export async function getSuccession(id: string) {
  const s = await q1<SuccRow & Record<string, unknown>>(
    `select s.*, p.code predecessor, p.label predecessor_label, p.expired_at predecessor_expired_at, n.code successor, n.label successor_label,
            pe.code predecessor_evaluator, pe.expired_at predecessor_evaluator_expired_at, se.code successor_evaluator
       from ir_successions s join ir_agents p on p.id = s.predecessor_id join ir_agents n on n.id = s.successor_id
       left join ir_agents pe on pe.id = s.predecessor_evaluator_id left join ir_agents se on se.id = s.successor_evaluator_id where s.id = $1`, [id]);
  if (!s) throw new ApiError(404, "succession_not_found");
  const p = await parts(id);
  const gi = gateInput(s.kind, p);
  return {
    succession: s, ...p,
    gate: migrationGate(gi),
    continuity: continuityReading(gi.capacities),
    responsibilityReading: responsibilityReading(gi.responsibility),
  };
}

const LEDGERED: Partial<Record<Part, Parameters<typeof record>[1]>> = {
  shapes: "ir_shape", criteria: "ir_criteria_change", responsibility: "ir_responsibility", capacities: "ir_capacity_check", challenges: "ir_challenge_test",
};

export async function addPart<P extends Part>(meId: string, userId: string, id: string, part: P, body: In<(typeof PART_SCHEMAS)[P]>) {
  return tx(async (c) => {
    const s = (await c.query<SuccRow>(`select * from ir_successions where id = $1 for update`, [id])).rows[0];
    if (!s) throw new ApiError(404, "succession_not_found");
    if (part === "advance") return advance(c, userId, s, (body as { to: SuccessionStatus }).to);
    if (s.status === "completed" || s.status === "withdrawn") throw new ApiError(409, "succession_closed", "A closed succession keeps its records; open a new one to change them.");
    const b = body as Record<string, unknown>;
    let newId: string;
    const ins = async (sql: string, vals: unknown[]) => (await c.query<{ id: string }>(sql, vals)).rows[0].id;
    switch (part) {
      case "shapes":
        newId = await ins(`insert into ir_shapes (succession_id, shape, ms, disposition, evidence, reason, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [id, b.shape, b.ms ?? null, b.disposition, b.evidence, b.reason, meId]);
        break;
      case "criteria":
        if (b.oldPassTransfers) throw new ApiError(422, "old_pass_cannot_transfer", "§5: an old pass is not carried over; test the successor on the new criterion.");
        newId = await ins(`insert into ir_criteria_changes (succession_id, old_criterion, new_criterion, reason, coverage_gaps, evidence, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [id, b.oldCriterion, b.newCriterion, b.reason, b.coverageGaps, b.evidence, meId]);
        break;
      case "responsibility": {
        const problems = responsibilityProblems(toResp({ ...b, record_preserved: b.recordPreserved, current_capacity: b.currentCapacity }));
        if (problems.length) throw new ApiError(422, "responsibility_incomplete", problems.join(", "));
        newId = await ins(`insert into ir_responsibility (succession_id, relation, holder, phase, disposition, record_preserved, current_capacity, authority, evidence, reason, created_by)
                            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [id, b.relation, b.holder, b.phase, b.disposition, b.recordPreserved, b.currentCapacity, b.authority, b.evidence, b.reason, meId]);
        break;
      }
      case "capacities":
        if ((b.status === "available" || b.status === "unavailable") && !b.evidence) throw new ApiError(422, "evidence_required");
        newId = await ins(`insert into ir_capacity_checks (succession_id, phase, capacity, holder, status, evidence, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [id, b.phase, b.capacity, b.holder, b.status, b.evidence, meId]);
        break;
      case "challenges":
        if (b.outcome !== "not_tested" && !b.evidence) throw new ApiError(422, "evidence_required");
        newId = await ins(`insert into ir_challenge_tests (succession_id, phase, kind, outcome, description, evidence, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [id, b.phase, b.kind, b.outcome, b.description, b.evidence, meId]);
        break;
      case "equivalence": {
        const bad = equivalenceGroundProblems(b.ground as string | null);
        if (b.status === "met" && bad.length) throw new ApiError(422, "not_a_ground_for_equivalence", `${bad.join(", ")}: speed, inherited-score accuracy or richer sensors do not establish equivalence (MHEG).`);
        newId = await ins(`insert into ir_equivalence (succession_id, condition, status, ground, created_by) values ($1,$2,$3,$4,$5) returning id`, [id, b.condition, b.status, b.ground, meId]);
        break;
      }
      case "declines":
        newId = await ins(`insert into ir_declines (succession_id, body, alternative_route, created_by) values ($1,$2,$3,$4) returning id`, [id, b.body, b.alternativeRoute, meId]);
        break;
      case "individuation":
        newId = await ins(`insert into ir_individuation (succession_id, signal, joint_operation, created_by) values ($1,$2,$3,$4) returning id`, [id, b.signal, b.jointOperation, meId]);
        break;
      case "close-individuation": {
        const r = await c.query(`update ir_individuation set status = 'closed', finding = $3 where id = $2 and succession_id = $1 and status = 'open' returning id`, [id, b.individuationId, b.finding]);
        if (!r.rowCount) throw new ApiError(404, "open_investigation_not_found");
        newId = String(b.individuationId);
        break;
      }
      default:
        throw new ApiError(404, "unknown_part");
    }
    const lt = LEDGERED[part];
    if (lt) await record(c, lt, newId);
    await audit({ actorId: userId, orgId: null, action: `iros.${part}`, targetType: "ir_succession", targetId: id, detail: { record: newId } }, c);
    return { id: newId };
  });
}

async function advance(c: PoolClient, userId: string, s: SuccRow, to: SuccessionStatus) {
  const p = await parts(s.id, c);
  const gate = migrationGate(gateInput(s.kind, p));
  const blockers = successionNext(s.status, to, gate);
  if (blockers.length) throw new ApiError(409, "succession_blocked", blockers.join(", "), { blockers });
  if (to === "handoff") await c.query(`update ir_successions set status = 'handoff', handoff_at = now() where id = $1`, [s.id]);
  else if (to === "withdrawn") await c.query(`update ir_successions set status = 'withdrawn' where id = $1`, [s.id]);
  else {
    await c.query(`update ir_successions set status = 'completed', completed_at = now() where id = $1`, [s.id]);
    // The old evaluator expires; its records stay. The predecessor agent is not deleted or scored.
    if (s.predecessor_evaluator_id) {
      await c.query(`update ir_agents set expired_at = now(), expiry_reason = $2 where id = $1 and expired_at is null`, [s.predecessor_evaluator_id, `superseded by succession ${s.code}`]);
    }
    if (s.kind === "ai_model" || s.kind === "node") {
      await c.query(`update ir_agents set expired_at = now(), expiry_reason = $2 where id = $1 and expired_at is null`, [s.predecessor_id, `succeeded by ${s.code}`]);
    }
  }
  await audit({ actorId: userId, orgId: null, action: `iros.succession.${to}`, targetType: "ir_succession", targetId: s.id, detail: { notes: gate.notes } }, c);
  return { id: s.id, status: to, notes: gate.notes };
}

// ---------- IROS protections ----------

export async function createProtection(meId: string, userId: string, p: In<typeof ProtectionSchema>) {
  const problems = protectionProblems(p);
  if (problems.length) throw new ApiError(422, "protection_incomplete", problems.join(", "));
  if (p.contribution !== "unresolved" && !p.contributionEvidence) throw new ApiError(422, "evidence_required");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into ir_protections (code, mechanism, resistance_mode, target_operation, actor_capability, permitted_intervention, reference_challenge, time_support, resource_cost,
                                   outcome, fallback, restoration_test, correction_path, comparison_contract, bearer, regime, intervention_failed, intervener_had_route,
                                   contribution, contribution_evidence, data_kind, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) on conflict (code) do nothing returning id`,
      [p.code, p.mechanism, p.resistanceMode, p.targetOperation, p.actorCapability, p.permittedIntervention, p.referenceChallenge, p.timeSupport, p.resourceCost,
        p.outcome, p.fallback, p.restorationTest, p.correctionPath, p.comparisonContract, p.bearer, p.regime, p.interventionFailed, p.intervenerHadRoute,
        p.contribution, p.contributionEvidence, p.dataKind, meId]);
    if (!rows[0]) throw new ApiError(409, "protection_code_taken");
    await record(c, "ir_protection", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "iros.protection.create", targetType: "ir_protection", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function listProtections() {
  const rows = await q<Record<string, unknown>>(`select * from ir_protections order by created_at desc limit 200`);
  return rows.map((r) => ({
    ...r,
    finding: irosFinding({ interventionFailed: !!r.intervention_failed, comparisonContract: r.comparison_contract as string | null, contribution: r.contribution as never, intervenerHadRoute: r.intervener_had_route as boolean | null }),
  }));
}

/** Records the current bearer and regime. If either changed, the prior finding expires (it is kept, marked expired). */
export async function checkProtection(userId: string, id: string, now: In<typeof ProtectionChangeSchema>) {
  return tx(async (c) => {
    const p = (await c.query<{ bearer: string; regime: string; expired_at: Date | null }>(`select bearer, regime, expired_at from ir_protections where id = $1 for update`, [id])).rows[0];
    if (!p) throw new ApiError(404, "protection_not_found");
    const e = protectionExpiry(p, now);
    if (e.expired && !p.expired_at) await c.query(`update ir_protections set expired_at = now(), expiry_reason = $2 where id = $1`, [id, e.reason]);
    await audit({ actorId: userId, orgId: null, action: "iros.protection.check", targetType: "ir_protection", targetId: id, detail: { ...e, ...now } }, c);
    return e;
  });
}
