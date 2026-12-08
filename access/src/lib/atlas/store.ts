import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { claimProblems, dependencyReading, registerReading, type DependencyRow } from "./core";
import type { ClaimSchema, DependencySchema, InvestigationSchema, RelationSchema, SubstrateRunSchema } from "./validation";
import { CLOCKS, FIVE_S_KEYS, chainReading, relationIsHypothetical, relationProblems, substrateComparison, substrateRunProblems, type ShapeRelation, type SubstrateRun } from "./multiscale";

type In<T extends z.ZodType> = z.infer<T>;
type Row = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Book VII §9: a module that has expired keeps its records readable but accepts nothing new. */
async function institutionOperating() {
  const r = await q1<{ status: string }>(`select status from cx_institutions where code = 'ATLAS'`);
  if (!r || r.status !== "operating") throw new ApiError(409, "institution_not_operating");
}

async function investigationRow(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "investigation_not_found");
  const r = await q1<Row>(`select * from qa_investigations where id = $1`, [id]);
  if (!r) throw new ApiError(404, "investigation_not_found");
  return r;
}

export async function listInvestigations() {
  return q<Row>(`select i.id, i.code, i.target_service, i.technology_contrast, i.quantum_execution, i.data_kind, i.created_at,
                        (select count(*)::int from qa_claims c where c.investigation_id = i.id) claims,
                        (select count(*)::int from qa_dependencies d where d.investigation_id = i.id) dependencies
                   from qa_investigations i order by i.created_at desc limit 200`);
}

export async function createInvestigation(meId: string, userId: string, p: In<typeof InvestigationSchema>) {
  await institutionOperating();
  if (await q1(`select 1 from qa_investigations where code = $1`, [p.code])) throw new ApiError(409, "code_taken");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into qa_investigations (code, target_service, technology_contrast, task, interval_label, boundary, quantum_execution, data_kind, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [p.code, p.targetService, p.technologyContrast, p.task, p.intervalLabel, p.boundary, p.quantumExecution, p.dataKind, meId]);
    await record(c, "qa_investigation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "qa.investigation.create", targetType: "qa_investigation", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function investigationDetail(id: string) {
  const inv = await investigationRow(id);
  const [claims, deps, relations, runs] = await Promise.all([
    q<Row>(`select * from qa_claims where investigation_id = $1 order by created_at`, [id]),
    q<Row>(`select * from qa_dependencies where investigation_id = $1 order by ms, created_at`, [id]),
    q<Row>(`select * from qa_relations where investigation_id = $1 order by created_at`, [id]),
    q<Row>(`select * from qa_substrate_runs where investigation_id = $1 order by feature, created_at`, [id]),
  ]);
  return {
    investigation: inv, claims, dependencies: deps, relations, substrateRuns: runs,
    chain: chainReading(relations as { status: ShapeRelation["status"] }[]),
    substrates: substrateComparison(runs.map(runOf)),
    register: registerReading(claims.map((c) => ({ feature: c.feature, kind: c.kind, status: c.status, created_at: c.created_at }))),
    atlas: dependencyReading(deps as unknown as DependencyRow[]),
  };
}

export async function addClaim(meId: string, userId: string, id: string, c: In<typeof ClaimSchema>) {
  await institutionOperating();
  await investigationRow(id);
  const problems = claimProblems(c);
  if (problems.length) throw new ApiError(422, problems[0]);
  return tx(async (cl) => {
    const { rows } = await cl.query<{ id: string }>(
      `insert into qa_claims (investigation_id, feature, kind, status, ms, evidence, baseline, perturbation, renewed_observation, previous_positive, withdrawal, rivals_excluded, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [id, c.feature, c.kind, c.status, c.ms, c.evidence, c.baseline, c.perturbation, c.renewedObservation, c.previousPositive, c.withdrawal, c.rivalsExcluded, meId]);
    await record(cl, "qa_claim", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "qa.claim", targetType: "qa_investigation", targetId: id, detail: { feature: c.feature, kind: c.kind, status: c.status } }, cl);
    return rows[0];
  });
}

export async function addDependency(meId: string, userId: string, id: string, d: In<typeof DependencySchema>) {
  await institutionOperating();
  await investigationRow(id);
  if (!d.accessible && (d.contractual != null || d.physicalNecessity != null || d.replaceable !== "unresolved")) throw new ApiError(422, "inaccessible_not_assessed");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into qa_dependencies (investigation_id, ms, description, accessible, contractual, physical_necessity, replaceable, shared_root, valid_until, evidence_quality, evidence, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [id, d.ms, d.description, d.accessible, d.contractual, d.physicalNecessity, d.replaceable, d.sharedRoot, d.validUntil, d.evidenceQuality, d.evidence, meId]);
    await record(c, "qa_dependency", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "qa.dependency", targetType: "qa_investigation", targetId: id, detail: { ms: d.ms } }, c);
    return rows[0];
  });
}

const runOf = (r: Row): SubstrateRun => ({ feature: r.feature, task: r.task, substrate: r.substrate, execution: r.execution, outcome: r.outcome, interval: r.interval_label, disturbances: r.disturbances, evidence: r.evidence, deviceEvidence: r.device_evidence, ethicsReference: r.ethics_reference, previousPositive: r.previous_positive, rivalsExcluded: r.rivals_excluded });

/** Phase 11 §4: a relation between operational shapes at MS addresses, with its own bridge warrant. */
export async function addRelation(meId: string, userId: string, id: string, r: In<typeof RelationSchema>) {
  await institutionOperating();
  await investigationRow(id);
  const fiveS = Object.fromEntries(FIVE_S_KEYS.map((k) => [k, r[`s_${k}`]]).filter(([, v]) => v));
  const clocks = Object.fromEntries(CLOCKS.map((k) => [k, r[`clock_${k}`]]).filter(([, v]) => v));
  const rel: ShapeRelation = { ...r, fiveS, clocks };
  const problems = relationProblems(rel);
  if (problems.length) throw new ApiError(422, problems[0], undefined, { problems });
  const hypothetical = relationIsHypothetical(rel);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into qa_relations (investigation_id, from_shape, from_ms, to_shape, to_ms, kind, status, coupling, change_test, rival, five_s, address_domain, clocks, losses, documented, hypothetical, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id, hypothetical`,
      [id, r.fromShape, r.fromMs, r.toShape, r.toMs, r.kind, r.status, r.coupling, r.changeTest, r.rival, fiveS, r.addressDomain, clocks, r.losses, r.documented, hypothetical, meId]);
    await record(c, "qa_relation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "qa.relation", targetType: "qa_investigation", targetId: id, detail: { kind: r.kind, status: r.status, hypothetical } }, c);
    return rows[0];
  });
}

/** Phase 11 §4: one substrate run of one feature on one task. This build executes no hardware run. */
export async function addSubstrateRun(meId: string, userId: string, id: string, r: In<typeof SubstrateRunSchema>) {
  await institutionOperating();
  await investigationRow(id);
  const problems = substrateRunProblems(r);
  if (problems.length) throw new ApiError(422, problems[0], undefined, { problems });
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into qa_substrate_runs (investigation_id, feature, task, substrate, execution, outcome, interval_label, disturbances, evidence, device_evidence, ethics_reference, previous_positive, rivals_excluded, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [id, r.feature, r.task, r.substrate, r.execution, r.outcome, r.interval, r.disturbances, r.evidence, r.deviceEvidence, r.ethicsReference, r.previousPositive, r.rivalsExcluded, meId]);
    await record(c, "qa_substrate_run", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "qa.substrate_run", targetType: "qa_investigation", targetId: id, detail: { feature: r.feature, substrate: r.substrate, execution: r.execution, outcome: r.outcome } }, c);
    return rows[0];
  });
}
