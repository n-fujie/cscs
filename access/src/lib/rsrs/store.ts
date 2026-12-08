import "server-only";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { commit as cxCommit, settleCommitment } from "@/lib/constitution/store";
import {
  assignmentNext, capabilityStatus, compare, contractAdoptionProblems, eventProblems, needsApproval, operationAfter, participationNext, probeVerdict,
  retirementProblems, schedule,
  type AssignmentAction, type AssignmentStatus, type CapTest, type ClaimKind, type ContractStatus, type CrossVersion, type Floor, type Hazard, type OpStatus,
  type ParticipationState, type Policy, type ProbeVerdict, type SBearer, type SOp, type TestKind,
} from "./core";
import type {
  AssignmentActionSchema, BearerSchema, CapabilitySchema, CapabilityTestSchema, ContractActionSchema, ContractSchema, EventSchema, OperationActionSchema,
  OperationSchema, ParticipationActionSchema, ProblemSchema, ReviewSchema,
} from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
type Row = Record<string, any>;

async function institutionOperating(c?: PoolClient) {
  const sql = `select status from cx_institutions where code = 'RSRS'`;
  const r = c ? (await c.query(sql)).rows[0] : await q1(sql);
  if (!r || r.status !== "operating") throw new ApiError(409, "institution_not_operating", "RSRS is not operating; existing work can be serviced but no new allocation is made (Book VII §9).");
}

async function problemRow(id: string) {
  const p = await q1<Row>(`select * from rs_problems where id = $1`, [id]);
  if (!p) throw new ApiError(404, "problem_not_found");
  return p;
}

/** Who may resolve an appeal or cancel an allocation: the problem's accountable authority, or a live review mandate for RSRS (Book VII §4). */
async function hasAuthority(meId: string, problem: Row) {
  if (problem.authority_id === meId) return true;
  const m = await q1(`select 1 from cx_mandates m join cx_institutions i on i.id = m.institution_id
                       where m.holder_id = $1 and m.function = 'review' and i.code = 'RSRS' and m.ended_at is null and m.ends_at > now()`, [meId]);
  return !!m;
}

async function adoptedProposal(id: string, prefix: string) {
  const p = await q1<{ id: string; status: string; target_code: string }>(`select id, status, target_code from rcs_proposals where id = $1`, [id]);
  if (!p) throw new ApiError(404, "proposal_not_found");
  if (p.status !== "adopted") throw new ApiError(409, "proposal_not_adopted", "This needs a collective decision that has been adopted.");
  if (!p.target_code.startsWith(prefix)) throw new ApiError(422, "proposal_wrong_target", `The adopted proposal must concern ${prefix}….`);
  return p;
}

// ---------- §4 problems ----------

export async function createProblem(meId: string, userId: string, p: In<typeof ProblemSchema>) {
  await institutionOperating();
  if (p.intervalEnd <= p.intervalStart) throw new ApiError(422, "interval_invalid");
  if (await q1(`select 1 from rs_problems where code = $1`, [p.code])) throw new ApiError(409, "code_taken");
  const row = await q1<{ id: string }>(
    `insert into rs_problems (code, title, question, budget, interval_start, interval_end, authority, authority_id, policy, contract_code, data_kind, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$8) returning id`,
    [p.code, p.title, p.question, p.budget, p.intervalStart, p.intervalEnd, p.authority, meId, p.policy, p.contractCode ?? null, p.dataKind]);
  await audit({ actorId: userId, orgId: null, action: "rs.problem.create", targetType: "rs_problem", targetId: row!.id });
  return row!;
}

export async function listProblems() {
  return q(`select p.id, p.code, p.title, p.status, p.budget, p.interval_start, p.interval_end, p.data_kind, p.created_at,
                   (select count(*)::int from rs_operations o where o.problem_id = p.id) operations,
                   (select count(*)::int from rs_operations o where o.problem_id = p.id and o.status = 'completed') completed
              from rs_problems p order by p.created_at desc`);
}

/** The policy in force: an adopted standard (§12.7) overrides the problem's declared default. */
async function policyFor(problem: Row): Promise<{ policy: Policy; contractId: string | null }> {
  if (problem.contract_code) {
    const c = await q1<{ id: string; policy: Policy }>(`select id, policy from rs_contracts where code = $1 and status = 'adopted'`, [problem.contract_code]);
    if (c) return { policy: c.policy, contractId: c.id };
  }
  return { policy: problem.policy, contractId: null };
}

function budgetUsed(problemId: string) {
  // Failed work consumed its resources (§12.8); withdrawn or cancelled work did not.
  return q1<{ s: string }>(`select coalesce(sum(a.cost),0) s from rs_assignments a join rs_operations o on o.id = a.operation_id
                            where o.problem_id = $1 and a.status not in ('withdrawn','cancelled')`, [problemId]).then((r) => Number(r!.s));
}

export async function problemDetail(id: string) {
  const p = await problemRow(id);
  const [ops, parts, rounds, assigns, reviews, events, used, pol] = await Promise.all([
    q(`select o.*, r.code replicates_code,
              (select coalesce(array_agg(d.code order by d.code), '{}') from rs_operations d where d.id = any(o.depends_on)) depends_codes
         from rs_operations o left join rs_operations r on r.id = o.replicates_id where o.problem_id = $1 order by o.created_at`, [id]),
    q(`select pa.id, pa.state, pa.updated_at, b.id bearer_id, b.code, b.name, b.profile_id, pr.handle
         from rs_participation pa join rs_bearers b on b.id = pa.bearer_id left join rcs_profiles pr on pr.id = b.profile_id where pa.problem_id = $1 order by b.code`, [id]),
    q(`select r.id, r.policy, r.result, r.comparison, r.created_at, pr.handle created_by from rs_rounds r left join rcs_profiles pr on pr.id = r.created_by
        where r.problem_id = $1 order by r.created_at desc limit 10`, [id]),
    q(`select a.*, o.code op_code, o.hazard, o.patterns,
              (select coalesce(array_agg(b.code order by b.code), '{}') from rs_bearers b where b.id = any(a.bearer_ids)) bearer_codes,
              (select coalesce(json_agg(json_build_object('bearer', b.code, 'decision', c.decision)), '[]') from rs_consents c join rs_bearers b on b.id = c.bearer_id where c.assignment_id = a.id) consents,
              (select coalesce(array_agg(b.id), '{}') from rs_bearers b where b.id = any(a.bearer_ids) and b.kind = 'human') human_ids
         from rs_assignments a join rs_operations o on o.id = a.operation_id where o.problem_id = $1 order by a.created_at desc`, [id]),
    q(`select v.*, pr.handle created_by from rs_reviews v left join rcs_profiles pr on pr.id = v.created_by where v.problem_id = $1 order by v.created_at desc`, [id]),
    q(`select kind, fields, evidence, created_at from rs_events where problem_id = $1 order by created_at desc limit 50`, [id]),
    budgetUsed(id), policyFor(p),
  ]);
  return { problem: p, operations: ops, participation: parts, rounds, assignments: assigns, reviews, events, budgetUsed: used, budgetLeft: Number(p.budget) - used, policy: pol };
}

// ---------- §6 operations ----------

export async function addOperation(meId: string, userId: string, problemId: string, o: In<typeof OperationSchema>) {
  await institutionOperating();
  const p = await problemRow(problemId);
  if (p.status !== "active") throw new ApiError(409, "problem_not_active");
  const others = await q<{ id: string; code: string }>(`select id, code from rs_operations where problem_id = $1`, [problemId]);
  const byCode = new Map(others.map((x) => [x.code, x.id]));
  if (byCode.has(o.code)) throw new ApiError(409, "code_taken");
  // §6: dependencies point only at operations already registered, so the graph is acyclic by
  // construction. A feedback loop must be written as explicit bounded iterations.
  const deps = o.dependsOn.map((c) => { const id = byCode.get(c); if (!id) throw new ApiError(422, "dependency_not_found", c); return id; });
  const rep = o.replicates ? byCode.get(o.replicates) : null;
  if (o.replicates && !rep) throw new ApiError(422, "replicated_operation_not_found", o.replicates);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rs_operations (problem_id, code, title, patterns, input_contract, output_contract, failure_conditions, caps, duration, depends_on, replicates_id, hazard, exploratory, data_kind, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
      [problemId, o.code, o.title, o.patterns, o.inputContract, o.outputContract, o.failureConditions, o.caps, o.duration, deps, rep, o.hazard, o.exploratory, o.dataKind, meId]);
    await record(c, "rs_operation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rs.operation.create", targetType: "rs_operation", targetId: rows[0].id, detail: { hazard: o.hazard } }, c);
    return rows[0];
  });
}

export async function operationAction(meId: string, userId: string, id: string, a: In<typeof OperationActionSchema>) {
  const op = await q1<Row>(`select * from rs_operations where id = $1`, [id]);
  if (!op) throw new ApiError(404, "not_found");
  const status = op.status as OpStatus;
  let set: { status: OpStatus; extra?: Record<string, unknown> };
  switch (a.action) {
    case "validate":
      if (status !== "proposed") throw new ApiError(409, "transition_not_allowed");
      if (a.validUntil <= new Date()) throw new ApiError(422, "validity_in_past");
      set = { status: "validated", extra: { evidence: a.evidence, evidence_valid_until: a.validUntil } };
      break;
    case "revalidate":
      // §13: expired evidence triggers revalidation; the operation goes back to proposed, not away.
      if (status !== "validated") throw new ApiError(409, "transition_not_allowed");
      set = { status: "proposed", extra: { evidence_valid_until: null, closing_reason: a.reason } };
      break;
    case "cancel":
      if (!["proposed", "validated"].includes(status)) throw new ApiError(409, "transition_not_allowed");
      set = { status: "cancelled", extra: { closing_reason: a.reason } };
      break;
    case "retire": {
      const deps = await q<{ code: string; status: OpStatus }>(`select code, status from rs_operations where $1 = any(depends_on) or replicates_id = $1`, [id]);
      const problems = retirementProblems({ status, residualFunctions: a.residualFunctions }, deps);
      if (problems.length) throw new ApiError(409, problems[0], problems.join(", "));
      set = { status: "retired", extra: { residual_functions: a.residualFunctions, closing_reason: a.reason } };
      break;
    }
  }
  const extra = set.extra ?? {};
  const cols = Object.keys(extra);
  await q(`update rs_operations set status = $2${cols.map((k, i) => `, ${k} = $${i + 3}`).join("")} where id = $1`, [id, set.status, ...cols.map((k) => extra[k])]);
  await audit({ actorId: userId, orgId: null, action: `rs.operation.${a.action}`, targetType: "rs_operation", targetId: id, detail: { by: meId } });
  return { status: set.status };
}

// ---------- bearers and §9 capabilities ----------

export async function createBearer(meId: string, userId: string, b: In<typeof BearerSchema>) {
  await institutionOperating();
  if (await q1(`select 1 from rs_bearers where code = $1`, [b.code])) throw new ApiError(409, "code_taken");
  if (b.kind === "human" && await q1(`select 1 from rs_bearers where profile_id = $1`, [meId])) throw new ApiError(409, "already_registered", "You are already registered as a bearer.");
  let resourceId: string | null = null;
  if (b.resourceCode) {
    if (b.kind === "human") throw new ApiError(422, "human_not_a_resource", "A body is not a productive resource and is not linked to one.");
    const r = await q1<{ id: string }>(`select id from cx_resources where code = $1`, [b.resourceCode]);
    if (!r) throw new ApiError(404, "resource_not_found");
    resourceId = r.id;
  }
  const row = await q1<{ id: string }>(
    `insert into rs_bearers (code, name, kind, owner, failure_domains, capacity, cost_per_unit, profile_id, resource_id, data_kind, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [b.code, b.name, b.kind, b.owner, b.failureDomains, b.capacity, b.costPerUnit, b.kind === "human" ? meId : null, resourceId, b.dataKind, meId]);
  await audit({ actorId: userId, orgId: null, action: "rs.bearer.create", targetType: "rs_bearer", targetId: row!.id, detail: { kind: b.kind } });
  return row!;
}

type CapRow = { id: string; bearer_id: string; cap: string; claim_kind: ClaimKind; claimed_by: string | null; valid_until: Date | null; status: string };

async function capTests(capIds: string[]) {
  if (!capIds.length) return new Map<string, CapTest[]>();
  const rows = await q<{ capability_id: string; kind: TestKind; outcome: "pass" | "fail"; tested_by: string | null; created_at: Date }>(
    `select capability_id, kind, outcome, tested_by, created_at from rs_capability_tests where capability_id = any($1)`, [capIds]);
  const m = new Map<string, CapTest[]>();
  for (const r of rows) m.set(r.capability_id, [...(m.get(r.capability_id) ?? []), { kind: r.kind, outcome: r.outcome, testedBy: r.tested_by ?? "", at: r.created_at }]);
  return m;
}

export async function listBearers() {
  const bearers = await q<Row>(`select b.*, pr.handle, r.code resource_code from rs_bearers b left join rcs_profiles pr on pr.id = b.profile_id left join cx_resources r on r.id = b.resource_id order by b.kind, b.code`);
  const caps = await q<CapRow & Row>(`select c.*, pr.handle claimed_handle from rs_capabilities c left join rcs_profiles pr on pr.id = c.claimed_by order by c.created_at`);
  const tests = await capTests(caps.map((c) => c.id));
  const testRows = await q<Row>(`select t.capability_id, t.kind, t.outcome, t.evidence, t.created_at, pr.handle tested_by from rs_capability_tests t left join rcs_profiles pr on pr.id = t.tested_by order by t.created_at`);
  return bearers.map((b) => ({
    ...b,
    capabilities: caps.filter((c) => c.bearer_id === b.id).map((c) => {
      const live = capabilityStatus({ kind: c.claim_kind, claimedBy: c.claimed_by ?? "", bearerProfile: b.profile_id, validUntil: c.valid_until, tests: tests.get(c.id) ?? [] });
      return { ...c, live: live.status, missing: live.missing, ignored: live.ignored, tests: testRows.filter((t) => t.capability_id === c.id) };
    }),
  }));
}

/** §9: anyone may propose a capability for a machine; only the person themself proposes one for a body. */
export async function claimCapability(meId: string, userId: string, bearerId: string, c: In<typeof CapabilitySchema>) {
  const b = await q1<{ kind: string; profile_id: string | null }>(`select kind, profile_id from rs_bearers where id = $1`, [bearerId]);
  if (!b) throw new ApiError(404, "not_found");
  if (b.kind === "human" && b.profile_id !== meId) throw new ApiError(403, "only_the_person", "Only the person themself can propose a capability for their own body.");
  const row = await q1<{ id: string }>(
    `insert into rs_capabilities (bearer_id, cap, claim_kind, description, valid_until, claimed_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [bearerId, c.cap, c.claimKind, c.description, c.validUntil ?? null, meId]);
  await audit({ actorId: userId, orgId: null, action: "rs.capability.claim", targetType: "rs_capability", targetId: row!.id, detail: { kind: c.claimKind } });
  return { id: row!.id, status: "proposed" };
}

export async function addCapabilityTest(meId: string, userId: string, capId: string, t: In<typeof CapabilityTestSchema>) {
  const cap = await q1<CapRow & { profile_id: string | null }>(`select c.*, b.profile_id from rs_capabilities c join rs_bearers b on b.id = c.bearer_id where c.id = $1`, [capId]);
  if (!cap) throw new ApiError(404, "not_found");
  if (cap.claimed_by === meId || cap.profile_id === meId) throw new ApiError(403, "test_not_independent", "A capability is tested by someone other than its claimant and its bearer.");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(`insert into rs_capability_tests (capability_id, kind, outcome, evidence, tested_by) values ($1,$2,$3,$4,$5) returning id`, [capId, t.kind, t.outcome, t.evidence, meId]);
    await record(c, "rs_capability_test", rows[0].id);
    const all = (await c.query<{ kind: TestKind; outcome: "pass" | "fail"; tested_by: string; created_at: Date }>(`select kind, outcome, tested_by, created_at from rs_capability_tests where capability_id = $1`, [capId])).rows;
    const s = capabilityStatus({ kind: cap.claim_kind, claimedBy: cap.claimed_by ?? "", bearerProfile: cap.profile_id, validUntil: cap.valid_until, tests: all.map((x) => ({ kind: x.kind, outcome: x.outcome, testedBy: x.tested_by, at: x.created_at })) });
    await c.query(`update rs_capabilities set status = $2, verified_at = case when $2 = 'verified' then now() else verified_at end where id = $1`, [capId, s.status]);
    await audit({ actorId: userId, orgId: null, action: "rs.capability.test", targetType: "rs_capability", targetId: capId, detail: { kind: t.kind, outcome: t.outcome, status: s.status } }, c);
    return { id: rows[0].id, status: s.status, missing: s.missing };
  });
}

// ---------- §12.11 participation ----------

export async function join(meId: string, userId: string, problemId: string, bearerId: string) {
  const b = await q1<{ profile_id: string | null }>(`select profile_id from rs_bearers where id = $1 and kind = 'human'`, [bearerId]);
  if (!b) throw new ApiError(404, "not_found");
  if (b.profile_id !== meId) throw new ApiError(403, "only_the_participant");
  await problemRow(problemId);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(`insert into rs_participation (problem_id, bearer_id) values ($1,$2) on conflict (problem_id, bearer_id) do nothing returning id`, [problemId, bearerId]);
    if (!rows.length) throw new ApiError(409, "already_joined");
    await c.query(`insert into rs_participation_events (participation_id, to_state, action, reason, actor_id) values ($1,'active','join','Joined by consent',$2)`, [rows[0].id, meId]);
    await audit({ actorId: userId, orgId: null, action: "rs.participation.join", targetType: "rs_participation", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function participationAction(meId: string, userId: string, id: string, a: In<typeof ParticipationActionSchema>) {
  const pa = await q1<{ id: string; state: ParticipationState; problem_id: string; profile_id: string }>(
    `select pa.id, pa.state, pa.problem_id, b.profile_id from rs_participation pa join rs_bearers b on b.id = pa.bearer_id where pa.id = $1`, [id]);
  if (!pa) throw new ApiError(404, "not_found");
  const problem = await problemRow(pa.problem_id);
  const isSelf = pa.profile_id === meId;
  const next = participationNext(pa.state, a.action, { isSelf, hasAuthority: !isSelf && await hasAuthority(meId, problem) });
  if (!next.ok) throw new ApiError(next.reason === "transition_not_allowed" ? 409 : 403, next.reason);
  return tx(async (c) => {
    await c.query(`update rs_participation set state = $2, updated_at = now() where id = $1`, [id, next.to]);
    await c.query(`insert into rs_participation_events (participation_id, from_state, to_state, action, reason, actor_id) values ($1,$2,$3,$4,$5,$6)`, [id, pa.state, next.to, a.action, a.reason, meId]);
    // §12.11: refusal or exit withdraws the participant from any open allocation, without penalty.
    if (next.to !== "active" && next.to !== "eligible") {
      const open = (await c.query<{ id: string; operation_id: string; commitment_ids: string[] }>(
        `select a.id, a.operation_id, a.commitment_ids from rs_assignments a join rs_operations o on o.id = a.operation_id join rs_participation pa on pa.problem_id = o.problem_id
          where pa.id = $1 and pa.bearer_id = any(a.bearer_ids) and a.status in ('proposed','reserved','running')`, [id])).rows;
      for (const x of open) {
        await c.query(`update rs_assignments set status = 'withdrawn', note = 'sys:participant_withdrew' where id = $1`, [x.id]);
        await c.query(`update rs_operations set status = 'validated' where id = $1`, [x.operation_id]);
      }
      for (const x of open) for (const cid of x.commitment_ids) await c.query(`update cx_commitments set status = 'released' where id = $1 and status in ('proposed','committed')`, [cid]);
    }
    await audit({ actorId: userId, orgId: null, action: `rs.participation.${a.action}`, targetType: "rs_participation", targetId: id, detail: { to: next.to } }, c);
    return { state: next.to };
  });
}

// ---------- §4, §7, §12 allocation rounds ----------

async function scheduleInput(problemId: string) {
  const ops = await q<Row>(`select o.*, (o.evidence_valid_until is not null and o.evidence_valid_until > now()) valid,
                                   (select a.domains from rs_assignments a where a.operation_id = o.id and a.status in ('proposed','reserved','running','checking','completed') order by a.created_at desc limit 1) domains
                              from rs_operations o where o.problem_id = $1`, [problemId]);
  const bearers = await q<Row>(`select b.*, pa.state from rs_bearers b left join rs_participation pa on pa.bearer_id = b.id and pa.problem_id = $1`, [problemId]);
  const caps = await q<CapRow>(`select * from rs_capabilities`);
  const tests = await capTests(caps.map((c) => c.id));
  const busy = await q<{ id: string; d: string }>(
    `select b id, sum(o.duration) d from rs_assignments a join rs_operations o on o.id = a.operation_id, unnest(a.bearer_ids) b
      where a.status in ('proposed','reserved','running','checking') group by b`);
  const used = new Map(busy.map((x) => [x.id, Number(x.d)]));
  const sops: SOp[] = ops.map((o) => ({
    id: o.id, code: o.code, caps: o.caps, duration: o.duration, dependsOn: o.depends_on, replicates: o.replicates_id, hazard: o.hazard as Hazard,
    patterns: o.patterns, exploratory: o.exploratory, status: o.status, evidenceValid: o.valid, bundleDomains: o.domains,
  }));
  const sb: SBearer[] = bearers.map((b) => ({
    id: b.id, code: b.code, kind: b.kind, owner: b.owner, failureDomains: b.failure_domains, costPerUnit: Number(b.cost_per_unit),
    capacity: Math.max(0, Number(b.capacity) - (used.get(b.id) ?? 0)),
    // Only a person who has joined this problem and is active can be assigned; machines need no consent.
    consenting: b.kind !== "human" || b.state === "active",
    caps: caps.filter((c) => c.bearer_id === b.id).map((c) => ({ cap: c.cap, status: capabilityStatus({ kind: c.claim_kind, claimedBy: c.claimed_by ?? "", bearerProfile: b.profile_id, validUntil: c.valid_until, tests: tests.get(c.id) ?? [] }).status })),
  }));
  return { ops: sops, bearers: sb };
}

/** The exact input and policy a round would use now (Phase 11: threshold dynamics run counterfactuals on it). */
export async function roundInput(problemId: string, policyOverride?: Policy) {
  const p = await problemRow(problemId);
  const { policy } = policyOverride ? { policy: policyOverride } : await policyFor(p);
  const base = await scheduleInput(problemId);
  return { problem: { id: p.id as string, code: p.code as string, status: p.status as string }, policy, input: { ...base, budget: Math.max(0, Number(p.budget) - await budgetUsed(problemId)) } };
}

export async function runRound(meId: string, userId: string, problemId: string, policyOverride?: Policy) {
  await institutionOperating();
  const p = await problemRow(problemId);
  if (p.status !== "active") throw new ApiError(409, "problem_not_active");
  const { policy, contractId } = policyOverride ? { policy: policyOverride, contractId: null } : await policyFor(p);
  const base = await scheduleInput(problemId);
  const input = { ...base, budget: Math.max(0, Number(p.budget) - await budgetUsed(problemId)) };
  const result = schedule(input, policy);
  const comparison = compare(input);
  const code = new Map(base.ops.map((o) => [o.id, o.code]));
  const named = { ...result, unmet: result.unmet.map((u) => ({ ...u, code: code.get(u.op) })) };
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(`insert into rs_rounds (problem_id, policy, contract_id, result, comparison, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
      [problemId, policy, contractId, JSON.stringify(named), JSON.stringify(comparison), meId]);
    await record(c, "rs_round", rows[0].id);
    const ids: string[] = [];
    for (const a of result.assignments) {
      const ins = await c.query<{ id: string }>(
        `insert into rs_assignments (round_id, operation_id, bearer_ids, domains, cost, human_time, needs_approval) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [rows[0].id, a.op, a.bundle, a.domains, a.cost, a.humanTime, a.needsApproval]);
      await c.query(`update rs_operations set status = 'allocated' where id = $1 and status = 'validated'`, [a.op]);
      await record(c, "rs_assignment", ins.rows[0].id);
      ids.push(ins.rows[0].id);
    }
    await audit({ actorId: userId, orgId: null, action: "rs.round.run", targetType: "rs_round", targetId: rows[0].id, detail: { policy, assigned: ids.length, unmet: result.unmet.length } }, c);
    return { id: rows[0].id, policy, assignments: ids, unmet: named.unmet, metrics: result.metrics, comparison };
  });
}

export async function assignmentAction(meId: string, userId: string, id: string, a: In<typeof AssignmentActionSchema>) {
  const as = await q1<Row>(`select a.*, o.problem_id, o.patterns, o.hazard, o.duration from rs_assignments a join rs_operations o on o.id = a.operation_id where a.id = $1`, [id]);
  if (!as) throw new ApiError(404, "not_found");
  const humans = await q<{ id: string; profile_id: string }>(`select id, profile_id from rs_bearers where id = any($1) and kind = 'human'`, [as.bearer_ids]);
  const mine = humans.find((h) => h.profile_id === meId);
  const problem = await problemRow(as.problem_id);
  const action = a.action as AssignmentAction;
  const next = assignmentNext(as.status as AssignmentStatus, action);
  if (!next.ok) throw new ApiError(409, next.reason);
  const op = { hazard: as.hazard as Hazard, patterns: as.patterns as string[] };

  if (action === "consent" || action === "refuse" || action === "withdraw") {
    if (!mine) throw new ApiError(403, "only_the_participant", "Only a person in this bundle can consent, refuse or withdraw for themself.");
  }
  if (action === "cancel" && !(await hasAuthority(meId, problem))) throw new ApiError(403, "no_authority");
  if (action === "reserve") {
    const consents = await q<{ bearer_id: string }>(`select bearer_id from rs_consents where assignment_id = $1 and decision = 'consent'`, [id]);
    if (humans.some((h) => !consents.some((c) => c.bearer_id === h.id))) throw new ApiError(409, "consent_missing", "Every person in the bundle must consent before resources are reserved (§4).");
  }
  if (action === "start") {
    if (needsApproval(op)) {
      // §9, §13: allocation never authorises a bodily intervention, augmentation or instrument control.
      if (!a.approvalProposalId) throw new ApiError(409, "approval_required", "This operation needs an adopted approval before it starts. RSRS itself never controls an instrument or a body.");
      await adoptedProposal(a.approvalProposalId, "RSRS-APPROVAL");
    }
  }
  if (action === "verify_pass" || action === "verify_fail") {
    if (meId === as.started_by || humans.some((h) => h.profile_id === meId)) throw new ApiError(403, "verification_not_independent", "Verification is done by someone outside the bundle who did not start it.");
  }

  // Reservation against Book VII capacity: a component linked to a certified resource takes a commitment.
  let commitmentIds: string[] = as.commitment_ids;
  if (action === "reserve") {
    const linked = await q<{ id: string; resource_id: string }>(`select id, resource_id from rs_bearers where id = any($1) and resource_id is not null`, [as.bearer_ids]);
    const made: string[] = [];
    try {
      for (const b of linked) {
        const r = await cxCommit(meId, userId, b.resource_id, { periodStart: new Date(), amount: as.duration, purpose: `RSRS assignment ${id}`, opportunityRef: null, ruleVersion: "book-v", idempotencyKey: `rs:${id}:${b.id}`, channel: null });
        made.push(r.id);
      }
    } catch (e) {
      for (const cid of made) await settleCommitment(meId, userId, cid, "release", "Reservation failed on another component");
      throw e;
    }
    commitmentIds = made;
  }

  return tx(async (c) => {
    if (action === "consent" || action === "refuse") {
      await c.query(`insert into rs_consents (assignment_id, bearer_id, decision) values ($1,$2,$3) on conflict (assignment_id, bearer_id) do update set decision = excluded.decision, created_at = now()`,
        [id, mine!.id, action === "consent" ? "consent" : "refuse"]);
      if (action === "consent") {
        await audit({ actorId: userId, orgId: null, action: "rs.assignment.consent", targetType: "rs_assignment", targetId: id }, c);
        return { status: as.status };
      }
    }
    await c.query(
      `update rs_assignments set status = $2, commitment_ids = $3,
              approval_proposal_id = coalesce($4, approval_proposal_id),
              started_by = case when $2 = 'running' then $5 else started_by end,
              verified_by = case when $2 in ('completed','failed') then $5 else verified_by end,
              note = coalesce($6, note) where id = $1`,
      [id, next.to, commitmentIds, a.approvalProposalId ?? null, meId, a.note ?? null]);
    const opTo = operationAfter(action);
    if (opTo) await c.query(`update rs_operations set status = $2 where id = $1`, [as.operation_id, opTo]);
    // Settle Book VII commitments: consumed on completion or failure, released on withdrawal or cancellation.
    if (["verify_pass", "verify_fail", "withdraw", "cancel", "refuse"].includes(action)) {
      const to = action === "verify_pass" || action === "verify_fail" ? "discharged" : "released";
      for (const cid of commitmentIds) await c.query(`update cx_commitments set status = $2 where id = $1 and status in ('proposed','committed')`, [cid, to]);
    }
    await audit({ actorId: userId, orgId: null, action: `rs.assignment.${action}`, targetType: "rs_assignment", targetId: id, detail: { to: next.to } }, c);
    return { status: next.to };
  });
}

// ---------- §8, §11 redistribution events; §4 reviews ----------

export async function recordEvent(meId: string, userId: string, e: In<typeof EventSchema>) {
  const problems = eventProblems(e.kind, e.fields, e.evidence);
  if (problems.length) throw new ApiError(422, "event_incomplete", problems.join(", "));
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(`insert into rs_events (problem_id, kind, fields, evidence, data_kind, recorded_by) values ($1,$2,$3,$4,$5,$6) returning id`,
      [e.problemId ?? null, e.kind, JSON.stringify(e.fields), e.evidence, e.dataKind, meId]);
    await record(c, "rs_event", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rs.event.record", targetType: "rs_event", targetId: rows[0].id, detail: { kind: e.kind } }, c);
    return rows[0];
  });
}

export async function listEvents() {
  return q(`select e.id, e.kind, e.fields, e.evidence, e.data_kind, e.created_at, p.code problem, pr.handle recorded_by
              from rs_events e left join rs_problems p on p.id = e.problem_id left join rcs_profiles pr on pr.id = e.recorded_by order by e.created_at desc limit 200`);
}

/** §4: the network reviews whether the allocation itself remains justified. Unmet demand is carried into the review. */
export async function addReview(meId: string, userId: string, problemId: string, r: In<typeof ReviewSchema>) {
  await problemRow(problemId);
  const last = await q1<{ result: { unmet: unknown[] } }>(`select result from rs_rounds where problem_id = $1 order by created_at desc limit 1`, [problemId]);
  const row = await q1<{ id: string }>(`insert into rs_reviews (problem_id, justified, reasons, unmet, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [problemId, r.justified, r.reasons, last?.result.unmet.length ?? 0, meId]);
  if (r.justified === "no") await q(`update rs_problems set status = 'reviewing' where id = $1 and status = 'active'`, [problemId]);
  await audit({ actorId: userId, orgId: null, action: "rs.review", targetType: "rs_problem", targetId: problemId, detail: { justified: r.justified } });
  return row!;
}

// ---------- §11, §12.7, §12.13 versioned standards and successor evaluators ----------

export async function proposeContract(meId: string, userId: string, k: In<typeof ContractSchema>) {
  return tx(async (c) => {
    const v = (await c.query<{ v: number }>(`select coalesce(max(version),0)::int v from rs_contracts where code = $1`, [k.code])).rows[0].v + 1;
    const { rows } = await c.query<{ id: string }>(
      `insert into rs_contracts (code, version, policy, criteria, evidence, affected, resource_consequences, trial_until, created_by)
       values ($1,$2,$3,$4,$5,$6,$7, now() + ($8 || ' days')::interval, $9) returning id`,
      [k.code, v, k.policy, k.criteria, k.evidence, k.affected, k.resourceConsequences, String(k.trialDays), meId]);
    await record(c, "rs_contract", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rs.contract.propose", targetType: "rs_contract", targetId: rows[0].id, detail: { code: k.code, version: v } }, c);
    return { id: rows[0].id, version: v };
  });
}

export async function listContracts() {
  const rows = await q<Row>(`select c.*, pr.handle created_by_handle from rs_contracts c left join rcs_profiles pr on pr.id = c.created_by order by c.code, c.version desc`);
  return rows.map((c) => ({ ...c, readiness: contractReadiness(c) }));
}

function contractReadiness(c: Row, proposalAdopted = true) {
  return contractAdoptionProblems({
    status: c.status as ContractStatus, crossVersion: c.cross_version as CrossVersion | null, probe: (c.probe?.verdict ?? null) as ProbeVerdict | null,
    floors: Object.fromEntries((c.floors as Floor[]).map((f) => [f, true])), lostCapacities: c.lost_capacities, proposalAdopted, trialEnded: new Date(c.trial_until) <= new Date(),
  }).filter((p) => p !== "proposal_not_adopted");
}

export async function contractAction(meId: string, userId: string, id: string, a: In<typeof ContractActionSchema>) {
  const k = await q1<Row>(`select * from rs_contracts where id = $1`, [id]);
  if (!k) throw new ApiError(404, "not_found");
  if (!["trial", "proposed"].includes(k.status)) throw new ApiError(409, "contract_closed");
  switch (a.action) {
    case "cross_version":
      await q(`update rs_contracts set cross_version = $2 where id = $1`, [id, JSON.stringify({ workload: a.workload, incumbent: a.incumbent, successor: a.successor })]);
      break;
    case "probe": {
      // The proposer cannot witness their own successor's probe.
      if (meId === k.created_by) throw new ApiError(403, "probe_not_independent");
      const verdict = probeVerdict(a);
      await q(`update rs_contracts set probe = $2 where id = $1`, [id, JSON.stringify({ ...a, verdict, by: meId, at: new Date() })]);
      await audit({ actorId: userId, orgId: null, action: "rs.contract.probe", targetType: "rs_contract", targetId: id, detail: { verdict } });
      return { verdict };
    }
    case "floors":
      await q(`update rs_contracts set floors = $2, lost_capacities = $3 where id = $1`, [id, a.floors, a.lostCapacities]);
      break;
    case "adopt": {
      await adoptedProposal(a.proposalId, "RSRS-STANDARD");
      const problems = contractReadiness(k);
      if (problems.length) throw new ApiError(409, problems[0], problems.join(", "));
      await tx(async (c) => {
        await c.query(`update rs_contracts set status = 'superseded' where code = $1 and status = 'adopted'`, [k.code]);
        await c.query(`update rs_contracts set status = 'adopted', proposal_id = $2 where id = $1`, [id, a.proposalId]);
        await audit({ actorId: userId, orgId: null, action: "rs.contract.adopt", targetType: "rs_contract", targetId: id }, c);
      });
      return { status: "adopted" };
    }
    case "reject":
      await q(`update rs_contracts set status = 'rejected', closing_reason = $2 where id = $1`, [id, a.reason]);
      break;
  }
  await audit({ actorId: userId, orgId: null, action: `rs.contract.${a.action}`, targetType: "rs_contract", targetId: id });
  return { ok: true };
}

export async function myBearer(meId: string) {
  return q1<{ id: string; code: string }>(`select id, code from rs_bearers where profile_id = $1`, [meId]);
}
