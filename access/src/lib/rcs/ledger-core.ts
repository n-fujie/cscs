import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

/** Pure ledger functions and the append step. No server-only import, so scripts (seed) can use it. */

export type RecordType = "evidence" | "version" | "verification" | "vote" | "proposal" | "rule_version"
  | "attribution" | "relation_claim" | "audit_item" | "pledge" | "rdt_observation" | "participation"
  | "cx_attestation" | "cx_reference" | "cx_threshold_finding" | "cx_expiry_case" | "cx_gate_report" | "cx_commitment"
  | "rs_operation" | "rs_capability_test" | "rs_assignment" | "rs_event" | "rs_contract" | "rs_round"
  | "pr_wdt_run" | "pr_observation" | "pr_line_action" | "pr_time_account"
  | "po_evidence" | "po_restriction" | "po_review" | "po_finding" | "po_delivery" | "po_obligation"
  | "qa_investigation" | "qa_claim" | "qa_dependency" | "ix_run"
  | "ir_succession" | "ir_shape" | "ir_criteria_change" | "ir_responsibility" | "ir_capacity_check" | "ir_challenge_test" | "ir_protection"
  | "qa_relation" | "qa_substrate_run" | "sch_version";
export const GENESIS = "0".repeat(64);
const LOCK_KEY = 7_202_612;

export function sha256hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

function norm(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])]));
  }
  return v === undefined ? null : v;
}

/** Deterministic JSON: sorted keys, Dates as ISO strings. */
export function canonical(v: unknown): string {
  return JSON.stringify(norm(v));
}

export function contentHash(type: RecordType, fields: Record<string, unknown>): string {
  return sha256hex(`${type}\n${canonical(fields)}`);
}

export function entryHash(prev: string, type: RecordType, id: string, content: string, at: string, deleted: boolean): string {
  return sha256hex([prev, type, id, content, at, deleted ? "1" : "0"].join("|"));
}

/** The fields of each record type that the ledger commits to. Withdrawal and status fields are excluded on purpose. */
export const LEDGER_SQL: Record<RecordType, string> = {
  evidence: `select id::text, work_id, contribution_id, owner_id, evidence_class, kind, description, sha256, reference, acquisition_path, ts_authority, ts_value, ts_token, visibility, supersedes_id, salt, recorded_at from rcs_evidence`,
  version: `select id::text, work_id, sha256, byte_size, file_name, hash_origin, note, registered_by, registered_at from rcs_work_versions`,
  verification: `select id::text, request_id, verifier_id, outcome, method, coi_declared, coi_statement, corrects_id, created_at from rcs_verifications`,
  vote: `select proposal_id || ':' || round || ':' || voter_id as id, proposal_id, round, voter_id, choice, created_at from rcs_votes`,
  proposal: `select id::text, kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, created_at from rcs_proposals`,
  rule_version: `select id::text, code, version, title, body, proposal_id, founding, effective_from, created_at, case when params = '{}'::jsonb then null else params end params from rcs_rule_versions`,
  attribution: `select id::text, work_id, relation, holder_profile_id, holder_entity_id, holder_label, description, basis, rule_reference, msoi_interval, created_by, created_at from rcs_attributions`,
  relation_claim: `select id::text, from_work, to_work, aspect, basis, asserted_by, created_at from rcs_relation_claims`,
  audit_item: `select id::text, audit_id, author_id, kind, aspect, finding_status, evidence_level, body, responds_to, created_at from rcs_audit_items`,
  pledge: `select id::text, guarantee_id, guarantor_id, commitment, hours_per_month, replaces_id, created_at from rcs_guarantee_pledges`,
  rdt_observation: `select id::text, subject_id, axis, context, institution, status, evidence_level, description, stated_reason, occurred_at, recorded_by, created_at from rcs_rdt_observations`,
  participation: `select id::text, opportunity_id, profile_id, path, guarantee_id, assisted_by, created_at from rcs_participations`,
  cx_attestation: `select id::text, register, subject_ref, claim, scope, authority, valid_from, valid_until, disposition, evidence, disposition_reason, fields, issued_by, data_kind, created_at from cx_attestations`,
  cx_reference: `select id::text, attestation_id, kind, from_register, to_register, purpose, outcome, carried, dropped, refusal_reason, requested_by, created_at from cx_references`,
  cx_threshold_finding: `select id::text, study_id, register, disposition, experiment, evidence, reason, created_by, created_at from cx_threshold_findings`,
  cx_expiry_case: `select id::text, institution_id, kind, successor_id, successor_description, reason, criteria, proposal_id, objection_until, created_by, created_at from cx_expiry_cases`,
  cx_gate_report: `select id::text, institution_id, gate, status, finding, uncertainty, helped, harmed, displaced, evidence, data_kind, created_by, created_at from cx_gate_reports`,
  cx_commitment: `select id::text, resource_id, period_start, amount, purpose, opportunity_ref, rule_version, idempotency_key, certificate_id, created_by, created_at from cx_commitments`,
  // Book V: status columns are left out so lifecycle transitions do not rewrite history; each transition is audited.
  rs_operation: `select id::text, problem_id, code, title, patterns, input_contract, output_contract, failure_conditions, caps, duration, depends_on, replicates_id, hazard, exploratory, data_kind, created_by, created_at from rs_operations`,
  rs_capability_test: `select id::text, capability_id, kind, outcome, evidence, tested_by, created_at from rs_capability_tests`,
  rs_assignment: `select id::text, round_id, operation_id, bearer_ids, domains, cost, human_time, needs_approval, created_at from rs_assignments`,
  rs_event: `select id::text, problem_id, kind, fields, evidence, data_kind, recorded_by, created_at from rs_events`,
  rs_contract: `select id::text, code, version, policy, criteria, evidence, affected, resource_consequences, trial_until, created_by, created_at from rs_contracts`,
  rs_round: `select id::text, problem_id, policy, contract_id, result, comparison, created_by, created_at from rs_rounds`,
  pr_wdt_run: `select id::text, industry_id, params, result, d_f, d_g, threshold_study_id, created_by, created_at from pr_wdt_runs`,
  pr_observation: `select id::text, industry_id, family, register, disposition, evidence, interval_label, created_by, created_at from pr_observations`,
  pr_line_action: `select id::text, industry_id, action, right_id, holder, justification, surviving_route, created_by, created_at from pr_line_actions`,
  pr_time_account: `select id::text, industry_id, cohort, cohort_size, period_label, saved_hours, returned_hours, reassigned_hours, unpaid_shift_hours, recaptured_hours, income_maintained, evidence, created_by, created_at from pr_time_accounts`,
  // Book IV: lifted_at and fulfilled_on are left out of the hash; lifting and fulfilling are audited separately.
  po_evidence: `select id::text, case_id, ms, time_window, bridge, status, claim, source, address_domain, s_scale, s_size, s_speed, s_structure, s_sensitivity, occurred_at, acquired_at, verified_at, losses, created_by, created_at from po_evidence`,
  po_restriction: `select id::text, case_id, channel, scope, ground, evidence, authority, decided_office, concerns_office, alternative_route, victim_safety, decided_on, review_due, decided_by, created_at from po_restrictions`,
  po_review: `select id::text, restriction_id, outcome, reviewer_office, reason, next_review_due, reviewed_by, created_at from po_reviews`,
  po_finding: `select id::text, restriction_id, status, evidence, created_by, created_at from po_findings`,
  po_delivery: `select id::text, restriction_id, kind, adequacy, evidence, created_by, created_at from po_deliveries`,
  po_obligation: `select id::text, case_id, bearer, description, due_on, created_by, created_at from po_obligations`,
  qa_investigation: `select id::text, code, target_service, technology_contrast, task, interval_label, boundary, quantum_execution, data_kind, created_by, created_at from qa_investigations`,
  qa_claim: `select id::text, investigation_id, feature, kind, status, ms, evidence, baseline, perturbation, renewed_observation, previous_positive, withdrawal, rivals_excluded, created_by, created_at from qa_claims`,
  qa_dependency: `select id::text, investigation_id, ms, description, accessible, contractual, physical_necessity, replaceable, shared_root, valid_until, evidence_quality, evidence, created_by, created_at from qa_dependencies`,
  ix_run: `select id::text, model_version, label, params, seeds, result_hash, created_by, created_at from ix_runs`,
  // Book VII §5 (Phase 11): lifecycle (status, handoff_at, completed_at, expired_at) is audited, not hashed.
  ir_succession: `select id::text, code, kind, predecessor_id, successor_id, predecessor_evaluator_id, successor_evaluator_id, scope, rule_version, data_kind, created_by, created_at from ir_successions`,
  ir_shape: `select id::text, succession_id, shape, ms, disposition, evidence, reason, created_by, created_at from ir_shapes`,
  ir_criteria_change: `select id::text, succession_id, old_criterion, new_criterion, reason, coverage_gaps, old_pass_transfers, evidence, created_by, created_at from ir_criteria_changes`,
  ir_responsibility: `select id::text, succession_id, relation, holder, phase, disposition, record_preserved, current_capacity, authority, evidence, reason, created_by, created_at from ir_responsibility`,
  ir_capacity_check: `select id::text, succession_id, phase, capacity, holder, status, evidence, created_by, created_at from ir_capacity_checks`,
  ir_challenge_test: `select id::text, succession_id, phase, kind, outcome, description, evidence, created_by, created_at from ir_challenge_tests`,
  qa_relation: `select id::text, investigation_id, from_shape, from_ms, to_shape, to_ms, kind, status, coupling, change_test, rival, five_s, address_domain, clocks, losses, documented, hypothetical, created_by, created_at from qa_relations`,
  qa_substrate_run: `select id::text, investigation_id, feature, task, substrate, execution, outcome, interval_label, disturbances, evidence, device_evidence, ethics_reference, previous_positive, rivals_excluded, created_by, created_at from qa_substrate_runs`,
  sch_version: `select * from (select v.id::text id, v.document_id, d.code, d.kind, v.version, v.content, v.reason, v.created_by, v.created_at from sch_versions v join sch_documents d on d.id = v.document_id) sv`,
  ir_protection: `select id::text, code, mechanism, resistance_mode, target_operation, actor_capability, permitted_intervention, reference_challenge, time_support, resource_cost, outcome, fallback, restoration_test, correction_path, comparison_contract, bearer, regime, intervention_failed, intervener_had_route, contribution, contribution_evidence, data_kind, created_by, created_at from ir_protections`,
};

/** Columns added after records were first ledgered. Left out of the hash while empty, so older entries still verify. */
const ADDED_LATER = ["params"];

export function fieldsOf(row: Record<string, unknown>): Record<string, unknown> {
  const { id: _id, ...rest } = row;
  for (const k of ADDED_LATER) if (rest[k] == null) delete rest[k];
  return rest;
}

/** Re-reads the record and appends its current content to the chain. Call inside the writing transaction. */
export async function record(c: PoolClient, type: RecordType, id: string): Promise<void> {
  const idCol = type === "vote" ? `proposal_id || ':' || round || ':' || voter_id` : "id::text";
  const { rows } = await c.query(`${LEDGER_SQL[type]} where ${idCol} = $1`, [id]);
  const deleted = rows.length === 0;
  const content = deleted ? "erased" : contentHash(type, fieldsOf(rows[0]));
  await c.query(`select pg_advisory_xact_lock($1)`, [LOCK_KEY]);
  const last = await c.query<{ entry_hash: string }>(`select entry_hash from rcs_ledger order by seq desc limit 1`);
  const prev = last.rows[0]?.entry_hash ?? GENESIS;
  const at = new Date().toISOString();
  await c.query(
    `insert into rcs_ledger (record_type, record_id, content_hash, prev_hash, entry_hash, at, record_deleted) values ($1,$2,$3,$4,$5,$6,$7)`,
    [type, id, content, prev, entryHash(prev, type, id, content, at, deleted), at, deleted],
  );
}

