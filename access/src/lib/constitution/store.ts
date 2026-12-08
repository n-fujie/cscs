import "server-only";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import {
  checkCapacity, checkConversion, creditorClassReport, dispositionProblems, evaluateThreshold, expiryNext, gateSummary,
  institutionStatusFor, interpretRdtCdt, mandateProblems, scopeFields, THRESHOLD_REGISTERS, timeDividend,
  type Disposition, type ExpiryState, type ExpiryStatus, type GateReport, type MandateFunction, type Register, type ThresholdKind, type TimeEntry, type Transmission,
} from "./core";
import type {
  AttestationSchema, CertificateSchema, CommitmentSchema, ExpiryActionSchema, ExpiryCaseSchema, FindingSchema, GateReportSchema, MandateSchema,
  ReferenceSchema, ResourceSchema, RightSchema, StudySchema, SuspensionSchema, TimeEntrySchema,
} from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

async function institution(code: string, c?: PoolClient) {
  const sql = `select id, code, name, kind, purpose, status, successor_id from cx_institutions where code = $1`;
  const r = c ? (await c.query(sql, [code])).rows[0] : await q1(sql, [code]);
  if (!r) throw new ApiError(404, "institution_not_found");
  return r as { id: string; code: string; name: string; kind: string; purpose: string; status: string; successor_id: string | null };
}

async function adoptedProposal(id: string) {
  const p = await q1<{ id: string; status: string; target_code: string }>(`select id, status, target_code from rcs_proposals where id = $1`, [id]);
  if (!p) throw new ApiError(404, "proposal_not_found");
  if (p.status !== "adopted") throw new ApiError(409, "proposal_not_adopted", "This needs a collective decision that has been adopted (trial and confirmation).");
  return p;
}

export async function listInstitutions() {
  return q(`select i.id, i.code, i.name, i.kind, i.purpose, i.status, s.code successor_code,
                   (select count(*)::int from cx_expiry_cases e where e.institution_id = i.id and e.status in ('proposed','transition','run_off')) open_cases
              from cx_institutions i left join cx_institutions s on s.id = i.successor_id order by i.created_at`);
}

// ---------- §2 attestations and §3 scoped references ----------

export async function createAttestation(meId: string, userId: string, a: In<typeof AttestationSchema>) {
  const problems = dispositionProblems(a.disposition, { evidence: a.evidence, reason: a.dispositionReason });
  if (problems.length) throw new ApiError(422, "disposition_incomplete", problems.join(", "));
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_attestations (register, subject_ref, claim, scope, authority, valid_until, disposition, evidence, disposition_reason, fields, issued_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [a.register, a.subjectRef, a.claim, a.scope, a.authority, a.validUntil ?? null, a.disposition, a.evidence, a.dispositionReason, JSON.stringify(a.fields), meId]);
    await record(c, "cx_attestation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "cx.attestation.create", targetType: "cx_attestation", targetId: rows[0].id, detail: { register: a.register } }, c);
    return rows[0];
  });
}

export async function listAttestations() {
  return q(`select a.id, a.register, a.subject_ref, a.claim, a.scope, a.authority, a.valid_from, a.valid_until, a.disposition, a.evidence, a.disposition_reason, a.created_at, p.handle issued_by
              from cx_attestations a left join rcs_profiles p on p.id = a.issued_by order by a.created_at desc limit 200`);
}

/**
 * §3: asks to carry an attestation into another register. Every request is recorded; a refused one is
 * kept with the text that forbids it, so attempts to convert (e.g. a research rating into financial
 * eligibility) are visible to members.
 */
export async function requestReference(meId: string, userId: string, r: In<typeof ReferenceSchema>) {
  const a = await q1<{ id: string; register: Register; fields: Record<string, unknown>; valid_until: Date | null }>(
    `select id, register, fields, valid_until from cx_attestations where id = $1`, [r.attestationId]);
  if (!a) throw new ApiError(404, "not_found");
  const d = checkConversion(a.register, r.toRegister, r.kind);
  const expired = !!a.valid_until && a.valid_until < new Date();
  const scoped = d.allowed && !expired ? scopeFields(d.transmission as Transmission, a.fields) : { kept: {}, dropped: Object.keys(a.fields) };
  const refusal = !d.allowed ? d.reason : expired ? "The attestation's validity interval has ended; an expired record is not carried forward (§3)." : null;
  const id = await tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_references (attestation_id, kind, from_register, to_register, purpose, outcome, carried, dropped, refusal_reason, requested_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [a.id, r.kind, a.register, r.toRegister, r.purpose, refusal ? "refused" : "issued", JSON.stringify(scoped.kept), scoped.dropped, refusal, meId]);
    await record(c, "cx_reference", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: refusal ? "cx.reference.refused" : "cx.reference.issue", targetType: "cx_reference", targetId: rows[0].id, detail: { from: a.register, to: r.toRegister, kind: r.kind } }, c);
    return rows[0].id;
  });
  if (refusal) throw new ApiError(422, "conversion_refused", refusal, { referenceId: id, prohibitedInference: d.allowed ? null : d.prohibitedInference });
  return { id, kind: r.kind, carried: scoped.kept, dropped: scoped.dropped };
}

export async function listReferences() {
  return q(`select r.id, r.kind, r.from_register, r.to_register, r.purpose, r.outcome, r.refusal_reason, r.dropped, r.created_at, p.handle requested_by
              from cx_references r left join rcs_profiles p on p.id = r.requested_by order by r.created_at desc limit 200`);
}

// ---------- §4 mandates and the creditor-class report ----------

export async function grantMandate(meId: string, userId: string, m: In<typeof MandateSchema>) {
  const p = await adoptedProposal(m.proposalId);
  if (!p.target_code.startsWith("MANDATE")) throw new ApiError(422, "proposal_not_a_mandate", "The adopted proposal must concern a mandate (target code MANDATE-…).");
  const holder = await q1<{ id: string }>(`select id from rcs_profiles where handle = $1 and deleted_at is null`, [m.holderHandle]);
  if (!holder) throw new ApiError(404, "holder_not_found");
  const inst = await institution(m.institutionCode);
  if (inst.status !== "operating") throw new ApiError(409, "institution_not_operating");
  const existing = await q<{ function: MandateFunction; ends_at: Date; ended_at: Date | null }>(`select function, ends_at, ended_at from cx_mandates where holder_id = $1`, [holder.id]);
  const problems = mandateProblems(existing, { function: m.function, days: m.days });
  if (problems.length) throw new ApiError(409, problems[0], problems.join(", "));
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_mandates (holder_id, function, scope, institution_id, proposal_id, ends_at, created_by) values ($1,$2,$3,$4,$5, now() + ($6 || ' days')::interval, $7) returning id`,
      [holder.id, m.function, m.scope, inst.id, p.id, String(m.days), meId]);
    await audit({ actorId: userId, orgId: null, action: "cx.mandate.grant", targetType: "cx_mandate", targetId: rows[0].id, detail: { function: m.function, days: m.days } }, c);
    return rows[0];
  });
}

/** A holder may step down at any time. Nobody else ends a mandate except by its end date or a new collective decision. */
export async function resignMandate(meId: string, userId: string, id: string, reason: string) {
  const r = await q(`update cx_mandates set ended_at = now(), ended_reason = $3 where id = $1 and holder_id = $2 and ended_at is null returning id`, [id, meId, reason]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "cx.mandate.resign", targetType: "cx_mandate", targetId: id });
}

export async function listMandates() {
  return q(`select m.id, p.handle holder, m.function, m.scope, i.code institution, m.starts_at, m.ends_at, m.ended_at, m.ended_reason, m.proposal_id,
                   (m.ended_at is null and m.ends_at > now()) active
              from cx_mandates m join rcs_profiles p on p.id = m.holder_id join cx_institutions i on i.id = m.institution_id order by m.starts_at desc`);
}

export async function creditorClass() {
  const rows = await q<{ profile_id: string; pledges: number; mandates: MandateFunction[] }>(
    `select p.id profile_id,
            (select count(*)::int from rcs_guarantee_pledges g where g.guarantor_id = p.id and g.status = 'active') pledges,
            coalesce((select array_agg(m.function) from cx_mandates m where m.holder_id = p.id and m.ended_at is null and m.ends_at > now()), '{}') mandates
       from rcs_profiles p where p.deleted_at is null`);
  return creditorClassReport(rows.map((r) => ({ profileId: r.profile_id, activePledges: r.pledges, mandates: r.mandates })));
}

// ---------- §3 resources, capacity and commitments; productive-resource rights ----------

export async function createResource(meId: string, userId: string, r: In<typeof ResourceSchema>) {
  const inst = await institution(r.institutionCode);
  if (inst.status !== "operating") throw new ApiError(409, "institution_not_operating");
  const dup = await q1(`select 1 from cx_resources where physical_ref = $1`, [r.physicalRef]);
  // §3: one physical resource cannot be registered (and so promised) twice under different names.
  if (dup) throw new ApiError(409, "physical_resource_already_registered");
  const row = await q1<{ id: string }>(
    `insert into cx_resources (code, name, kind, unit, physical_ref, institution_id, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [r.code, r.name, r.kind, r.unit, r.physicalRef, inst.id, meId]);
  await audit({ actorId: userId, orgId: null, action: "cx.resource.create", targetType: "cx_resource", targetId: row!.id });
  return row!;
}

export async function addCertificate(meId: string, userId: string, resourceId: string, c: In<typeof CertificateSchema>) {
  if (c.periodEnd <= c.periodStart) throw new ApiError(422, "period_invalid");
  const row = await q1<{ id: string }>(
    `insert into cx_capacity_certificates (resource_id, period_start, period_end, available, verified_by, method, stale_after, recorded_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [resourceId, c.periodStart, c.periodEnd, c.available, c.verifiedBy, c.method, c.staleAfter, meId]);
  await audit({ actorId: userId, orgId: null, action: "cx.capacity.certify", targetType: "cx_resource", targetId: resourceId, detail: { available: c.available } });
  return row!;
}

/**
 * §3: a new commitment is admitted only against a current certificate covering the period, and only if
 * proposed + committed + requested ≤ verified capacity (B − E ≥ g for a pool). The resource row is locked
 * so two federated requests cannot both take the last unit. Idempotent by key.
 */
export async function commit(meId: string, userId: string, resourceId: string, cm: In<typeof CommitmentSchema>) {
  const again = await q1<{ id: string; resource_id: string; amount: string }>(`select id, resource_id, amount from cx_commitments where idempotency_key = $1`, [cm.idempotencyKey]);
  if (again) {
    if (again.resource_id !== resourceId || Number(again.amount) !== cm.amount) throw new ApiError(409, "idempotency_key_reused");
    return { id: again.id, repeated: true };
  }
  // Book IV × Book VII: a draw on a financial pool is a fund transfer. It names the channel that executes it,
  // and an active fund_transfer restriction on that channel blocks it. The restriction names an alternative
  // route; it never names or blocks a person. A passed review date does not dissolve the restriction. Checked
  // before the transaction so that the refused attempt stays on the audit record.
  const kind = await q1<{ kind: string }>(`select kind from cx_resources where id = $1`, [resourceId]);
  if (kind?.kind === "financial_pool") {
    if (!cm.channel) throw new ApiError(422, "channel_required", "A draw on a financial pool names the channel that executes it.");
    const r = await q1<{ id: string; alternative_route: string }>(
      `select id, alternative_route from po_restrictions where channel = $1 and scope = 'fund_transfer' and lifted_at is null order by created_at desc limit 1`, [cm.channel]);
    if (r) {
      await audit({ actorId: userId, orgId: null, action: "cx.commitment.refused_restricted_channel", targetType: "po_restriction", targetId: r.id, detail: { resourceId, channel: cm.channel } });
      throw new ApiError(409, "channel_restricted", `This channel is under a fund_transfer restriction. Alternative route: ${r.alternative_route}`);
    }
  }
  return tx(async (c) => {
    const res = (await c.query<{ id: string; institution_status: string }>(
      `select r.id, i.status institution_status from cx_resources r join cx_institutions i on i.id = r.institution_id where r.id = $1 for update of r`, [resourceId])).rows[0];
    if (!res) throw new ApiError(404, "not_found");
    const cert = (await c.query<{ id: string; available: string; stale: boolean; period_start: Date; period_end: Date }>(
      `select id, available, stale_after <= now() stale, period_start, period_end from cx_capacity_certificates
        where resource_id = $1 and period_start <= $2 and period_end > $2 order by created_at desc limit 1`, [resourceId, cm.periodStart])).rows[0];
    const existing = cert ? Number((await c.query<{ s: string }>(
      `select coalesce(sum(amount),0) s from cx_commitments where resource_id = $1 and status in ('proposed','committed') and period_start >= $2 and period_start < $3`,
      [resourceId, cert.period_start, cert.period_end])).rows[0].s) : 0;
    const check = checkCapacity({ available: cert ? Number(cert.available) : null, stale: !!cert?.stale, existing, requested: cm.amount, institutionOperating: res.institution_status === "operating" });
    if (!check.ok) throw new ApiError(409, check.reason, check.detail);
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_commitments (resource_id, period_start, amount, purpose, opportunity_ref, rule_version, idempotency_key, certificate_id, created_by, channel)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [resourceId, cm.periodStart, cm.amount, cm.purpose, cm.opportunityRef, cm.ruleVersion, cm.idempotencyKey, cert!.id, meId, cm.channel]);
    await record(c, "cx_commitment", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "cx.commitment.create", targetType: "cx_commitment", targetId: rows[0].id, detail: { amount: cm.amount } }, c);
    return { id: rows[0].id, remaining: check.remaining };
  });
}

/** Servicing existing commitments stays possible even when new ones are blocked (stale certificate, run-off). */
export async function settleCommitment(meId: string, userId: string, id: string, action: "release" | "discharge", note: string) {
  const to = action === "release" ? "released" : "discharged";
  const r = await q(`update cx_commitments set status = $2 where id = $1 and status in ('proposed','committed') returning id`, [id, to]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: `cx.commitment.${action}`, targetType: "cx_commitment", targetId: id, detail: { note, by: meId } });
}

export async function listResources() {
  const res = await q<{ id: string; code: string; name: string; kind: string; unit: string; physical_ref: string; institution: string; institution_status: string; data_kind: string }>(
    `select r.id, r.code, r.name, r.kind, r.unit, r.physical_ref, i.code institution, i.status institution_status, r.data_kind
       from cx_resources r join cx_institutions i on i.id = r.institution_id order by r.code`);
  if (!res.length) return [];
  const ids = res.map((r) => r.id);
  const [certs, commits, rights, susp] = await Promise.all([
    q<{ id: string; resource_id: string; period_start: Date; period_end: Date; available: string; verified_by: string; stale: boolean; committed: string }>(
      `select c.id, c.resource_id, c.period_start, c.period_end, c.available, c.verified_by, c.stale_after <= now() stale,
              (select coalesce(sum(m.amount),0) from cx_commitments m where m.resource_id = c.resource_id and m.status in ('proposed','committed') and m.period_start >= c.period_start and m.period_start < c.period_end) committed
         from cx_capacity_certificates c where c.resource_id = any($1) order by c.period_start, c.created_at desc`, [ids]),
    q(`select id, resource_id, period_start, amount, status, purpose, opportunity_ref, created_at from cx_commitments where resource_id = any($1) order by created_at desc limit 500`, [ids]),
    q(`select id, resource_id, right_kind, holder, scope, valid_until, revoked_at from cx_resource_rights where resource_id = any($1) order by created_at`, [ids]),
    q(`select id, resource_id, operation, unsafe_evidence, surviving_route, review_by, lifted_at from cx_suspensions where resource_id = any($1) order by created_at desc`, [ids]),
  ]);
  return res.map((r) => ({
    ...r,
    certificates: certs.filter((c) => c.resource_id === r.id),
    commitments: commits.filter((c) => c.resource_id === r.id),
    rights: rights.filter((c) => c.resource_id === r.id),
    suspensions: susp.filter((c) => c.resource_id === r.id),
  }));
}

export async function grantRight(meId: string, userId: string, resourceId: string, r: In<typeof RightSchema>) {
  await adoptedProposal(r.proposalId);
  const row = await q1<{ id: string }>(
    `insert into cx_resource_rights (resource_id, right_kind, holder, scope, proposal_id, valid_until, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [resourceId, r.right, r.holder, r.scope, r.proposalId, r.validUntil ?? null, meId]);
  await audit({ actorId: userId, orgId: null, action: "cx.right.grant", targetType: "cx_resource", targetId: resourceId, detail: { right: r.right, holder: r.holder } });
  return row!;
}

/** §3: any member may suspend a demonstrably unsafe operation; review is due within 14 days. */
export async function suspend(meId: string, userId: string, resourceId: string, s: In<typeof SuspensionSchema>) {
  const row = await q1<{ id: string }>(
    `insert into cx_suspensions (resource_id, operation, unsafe_evidence, surviving_route, review_by, created_by) values ($1,$2,$3,$4, now() + ($5 || ' days')::interval, $6) returning id`,
    [resourceId, s.operation, s.unsafeEvidence, s.survivingRoute, String(s.reviewInDays), meId]);
  await audit({ actorId: userId, orgId: null, action: "cx.suspension.create", targetType: "cx_resource", targetId: resourceId });
  return row!;
}

/** Lifted by a member other than the one who suspended, with a reason. */
export async function liftSuspension(meId: string, userId: string, id: string, reason: string) {
  const r = await q(`update cx_suspensions set lifted_at = now(), lifted_reason = $3 where id = $1 and lifted_at is null and created_by is distinct from $2 returning id`, [id, meId, reason]);
  if (!r.length) throw new ApiError(409, "cannot_lift", "Only an open suspension can be lifted, and not by the member who filed it.");
  await audit({ actorId: userId, orgId: null, action: "cx.suspension.lift", targetType: "cx_suspension", targetId: id });
}

// ---------- §4 threshold studies (RDT, WDT, CDT) ----------

export async function createStudy(meId: string, userId: string, s: In<typeof StudySchema>) {
  if (s.kind !== "CDT" && s.scope === "wider") throw new ApiError(422, "wider_scope_is_cdt_only");
  const row = await q1<{ id: string }>(
    `insert into cx_threshold_studies (kind, title, boundary, subject, task_panel, horizon, disruptions, alternatives, scope, data_kind, industry, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [s.kind, s.title, s.boundary, s.subject, s.taskPanel, s.horizon, s.disruptions, s.alternatives, s.scope, s.dataKind, s.industry, meId]);
  await audit({ actorId: userId, orgId: null, action: "cx.threshold.study", targetType: "cx_threshold_study", targetId: row!.id, detail: { kind: s.kind } });
  return row!;
}

export async function addFinding(meId: string, userId: string, studyId: string, f: In<typeof FindingSchema>) {
  const s = await q1<{ kind: ThresholdKind }>(`select kind from cx_threshold_studies where id = $1`, [studyId]);
  if (!s) throw new ApiError(404, "not_found");
  const spec = THRESHOLD_REGISTERS[s.kind];
  if (![...spec.feasibility, ...(spec.wider ?? []), ...spec.observedApart].includes(f.register)) throw new ApiError(422, "register_not_in_kind", `${f.register} is not a ${s.kind} register.`);
  const problems = dispositionProblems(f.disposition, { evidence: f.evidence, reason: f.reason });
  if (problems.length) throw new ApiError(422, "disposition_incomplete", problems.join(", "));
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_threshold_findings (study_id, register, disposition, experiment, evidence, reason, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [studyId, f.register, f.disposition, f.experiment, f.evidence, f.reason, meId]);
    await record(c, "cx_threshold_finding", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "cx.threshold.finding", targetType: "cx_threshold_finding", targetId: rows[0].id, detail: { register: f.register } }, c);
    return rows[0];
  });
}

export async function listStudies() {
  const studies = await q<{ id: string; kind: ThresholdKind; title: string; boundary: string; subject: string; task_panel: string | null; horizon: string; disruptions: string | null; alternatives: string | null; scope: "local" | "wider"; data_kind: string; industry: string | null; created_at: Date; created_by: string | null }>(
    `select s.id, s.kind, s.title, s.boundary, s.subject, s.task_panel, s.horizon, s.disruptions, s.alternatives, s.scope, s.data_kind, s.industry, s.created_at, p.handle created_by
       from cx_threshold_studies s left join rcs_profiles p on p.id = s.created_by order by s.created_at desc limit 200`);
  if (!studies.length) return [];
  const fs = await q<{ id: string; study_id: string; register: string; disposition: Disposition; experiment: string; evidence: string | null; reason: string | null; created_at: Date }>(
    `select id, study_id, register, disposition, experiment, evidence, reason, created_at from cx_threshold_findings where study_id = any($1) order by created_at`, [studies.map((s) => s.id)]);
  return studies.map((s) => {
    const mine = fs.filter((f) => f.study_id === s.id);
    return { ...s, findings: mine, verdict: evaluateThreshold(s.kind, s.scope, mine) };
  });
}

/** §4 table: only within one declared relation (the two studies must state the same boundary). */
export async function interpretPair(rdtId: string, cdtId: string) {
  const all = await listStudies();
  const a = all.find((s) => s.id === rdtId), b = all.find((s) => s.id === cdtId);
  if (!a || !b || a.kind !== "RDT" || b.kind !== "CDT") throw new ApiError(422, "need_one_rdt_and_one_cdt");
  if (a.boundary.trim() !== b.boundary.trim()) throw new ApiError(422, "different_relations", "The §4 reading applies only within one declared relation; the boundaries differ.");
  if (b.scope !== "local") throw new ApiError(422, "cdt_must_be_local", "The §4 table reads local CDT feasibility.");
  const rdt = a.verdict.feasibility === "established", cdt = b.verdict.feasibility === "established";
  return { rdt, cdt, reading: interpretRdtCdt(rdt, cdt) };
}

// ---------- §7 time dividend ----------

export async function addTimeEntry(meId: string, userId: string, e: In<typeof TimeEntrySchema>) {
  const row = await q1<{ id: string }>(
    `insert into cx_time_entries (owner_id, account, phase, category, bearer, hours, support_adequate, output_required, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [meId, e.account, e.phase, e.category, e.bearer, e.hours, e.supportAdequate ?? null, e.outputRequired ?? null, e.note]);
  await audit({ actorId: userId, orgId: null, action: "cx.time.add", targetType: "cx_time_entry", targetId: row!.id });
  return row!;
}

export async function deleteTimeEntry(meId: string, id: string) {
  const r = await q(`delete from cx_time_entries where id = $1 and owner_id = $2 returning id`, [id, meId]);
  if (!r.length) throw new ApiError(404, "not_found");
}

/** Private to the member. Never read by any entitlement, guarantee or opportunity rule. */
export async function timeView(meId: string) {
  const rows = await q<{ id: string; account: string; phase: "before" | "after"; category: TimeEntry["category"]; bearer: TimeEntry["bearer"]; hours: string; support_adequate: boolean | null; output_required: boolean | null; note: string | null; created_at: Date }>(
    `select id, account, phase, category, bearer, hours, support_adequate, output_required, note, created_at from cx_time_entries where owner_id = $1 order by account, phase, created_at`, [meId]);
  const accounts = [...new Set(rows.map((r) => r.account))];
  return accounts.map((a) => {
    const xs = rows.filter((r) => r.account === a);
    return { account: a, entries: xs, result: timeDividend(xs.map((r) => ({ phase: r.phase, category: r.category, bearer: r.bearer, hours: Number(r.hours), supportAdequate: r.support_adequate, outputRequired: r.output_required }))) };
  });
}

// ---------- §9 expiry and replacement ----------

async function loadExpiryState(id: string, c?: PoolClient): Promise<{ row: Record<string, any>; state: ExpiryState }> {
  const run = <T extends Record<string, any>>(sql: string, p: unknown[]) => (c ? c.query(sql, p).then((r) => r.rows as T[]) : q<T>(sql, p));
  const row = (await run<Record<string, any>>(
    `select e.*, i.code institution_code, i.name institution_name, i.status institution_status, s.code successor_code, pr.status proposal_status, pr.title proposal_title, p.handle created_by_handle
       from cx_expiry_cases e join cx_institutions i on i.id = e.institution_id left join cx_institutions s on s.id = e.successor_id
       left join rcs_proposals pr on pr.id = e.proposal_id left join rcs_profiles p on p.id = e.created_by where e.id = $1`, [id]))[0];
  if (!row) throw new ApiError(404, "not_found");
  // One transaction client runs one query at a time; run the four reads in sequence inside a transaction.
  const all = <T,>(fs: (() => Promise<T>)[]) => (c ? fs.reduce(async (acc, f) => [...(await acc), await f()], Promise.resolve([] as T[])) : Promise.all(fs.map((f) => f())));
  const [obl, objs, ret, tests] = await all([
    () => run(`select id, kind, description, holder, status, holder_accepted, resolution, updated_at from cx_obligations where case_id = $1 order by created_at`, [id]),
    () => run(`select o.id, o.grounds, o.status, o.resolution, o.created_at, a.handle author, r.handle resolved_by from cx_expiry_objections o left join rcs_profiles a on a.id = o.author_id left join rcs_profiles r on r.id = o.resolved_by where o.case_id = $1 order by o.created_at`, [id]),
    () => run(`select id, record_class, permission_basis, custodian, retain_until from cx_retention_plans where case_id = $1 order by created_at`, [id]),
    () => run(`select t.id, t.phase, t.channel, t.worked, t.note, t.created_at, p.handle tested_by from cx_recourse_tests t left join rcs_profiles p on p.id = t.tested_by where t.case_id = $1 order by t.created_at`, [id]),
  ]);
  row.obligations = obl; row.objections = objs; row.retention = ret; row.recourseTests = tests;
  const state: ExpiryState = {
    status: row.status, kind: row.kind, hasSuccessor: !!row.successor_id || !!row.successor_description?.trim(),
    proposalStatus: row.proposal_status ?? null, objectionUntil: row.objection_until,
    openObjections: objs.filter((o: any) => o.status === "open").length, criteria: row.criteria ?? {},
    obligationsDeclared: row.obligations_declared, obligations: obl.map((o: any) => ({ status: o.status, holderAccepted: o.holder_accepted })),
    retentionPlans: ret.length, recourse: tests.map((t: any) => ({ phase: t.phase, worked: t.worked })),
    runoffFunding: row.runoff_funding, runoffUntil: row.runoff_until,
  };
  return { row, state };
}

export async function createExpiryCase(meId: string, userId: string, e: In<typeof ExpiryCaseSchema>) {
  const inst = await institution(e.institutionCode);
  if (inst.status !== "operating") throw new ApiError(409, "institution_not_operating");
  const succ = e.successorCode ? await institution(e.successorCode) : null;
  if (succ && succ.id === inst.id) throw new ApiError(422, "successor_is_self");
  if (e.kind === "replace" && !succ && !e.successorDescription) throw new ApiError(422, "successor_required");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_expiry_cases (institution_id, kind, successor_id, successor_description, reason, criteria, proposal_id, objection_until, created_by)
       values ($1,$2,$3,$4,$5,$6,$7, now() + ($8 || ' days')::interval, $9) returning id`,
      [inst.id, e.kind, succ?.id ?? null, e.successorDescription, e.reason, JSON.stringify(e.criteria), e.proposalId ?? null, String(e.objectionDays), meId]);
    await record(c, "cx_expiry_case", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "cx.expiry.open", targetType: "cx_expiry_case", targetId: rows[0].id, detail: { institution: inst.code, kind: e.kind } }, c);
    return rows[0];
  });
}

export async function listExpiryCases() {
  return q(`select e.id, i.code institution, e.kind, e.status, e.objection_until, e.created_at, s.code successor_code, e.successor_description
              from cx_expiry_cases e join cx_institutions i on i.id = e.institution_id left join cx_institutions s on s.id = e.successor_id order by e.created_at desc`);
}

export async function expiryDetail(id: string) {
  const { row, state } = await loadExpiryState(id);
  return Object.assign(row, { readiness: expiryNext(state) }) as Record<string, any> & { readiness: ReturnType<typeof expiryNext> };
}

const hist = (c: PoolClient, id: string, entry: Record<string, unknown>) =>
  c.query(`update cx_expiry_cases set history = history || $2::jsonb where id = $1`, [id, JSON.stringify([{ ...entry, at: new Date().toISOString() }])]);

export async function expiryAction(meId: string, userId: string, id: string, a: In<typeof ExpiryActionSchema>) {
  const { row } = await loadExpiryState(id);
  const open = ["proposed", "transition", "run_off"].includes(row.status);
  if (!open && a.action !== "object") throw new ApiError(409, "case_closed");
  const by = { by: meId, action: a.action };
  switch (a.action) {
    case "advance":
      return tx(async (c) => {
        await c.query(`select id from cx_expiry_cases where id = $1 for update`, [id]);
        const { state } = await loadExpiryState(id, c);
        const n = expiryNext(state);
        if (!n.next) throw new ApiError(409, "expiry_blocked", n.blockers.join(", "), { blockers: n.blockers });
        await c.query(`update cx_expiry_cases set status = $2 where id = $1`, [id, n.next]);
        const instStatus = institutionStatusFor(n.next as ExpiryStatus, state.kind);
        if (instStatus) {
          await c.query(`select set_config('cx.expiry_case', $1, true)`, [id]);
          await c.query(`update cx_institutions set status = $2, successor_id = coalesce($3, successor_id) where id = $1`, [row.institution_id, instStatus, n.next === "completed" ? row.successor_id : null]);
        }
        await hist(c, id, { ...by, to: n.next });
        await audit({ actorId: userId, orgId: null, action: "cx.expiry.advance", targetType: "cx_expiry_case", targetId: id, detail: { to: n.next } }, c);
        return { status: n.next };
      });
    case "withdraw": {
      if (row.status !== "proposed" || row.created_by !== meId) throw new ApiError(403, "only_proposer_while_proposed");
      return tx(async (c) => { await c.query(`update cx_expiry_cases set status = 'withdrawn' where id = $1`, [id]); await hist(c, id, { ...by, reason: a.reason }); return { status: "withdrawn" }; });
    }
    case "link_proposal": {
      const p = await q1<{ kind: string; target_code: string }>(`select kind, target_code from rcs_proposals where id = $1`, [a.proposalId]);
      if (!p || p.kind !== "retire" || p.target_code !== row.institution_code) throw new ApiError(422, "proposal_mismatch", "Link a 'retire' proposal whose target code is the institution's code.");
      return tx(async (c) => { await c.query(`update cx_expiry_cases set proposal_id = $2 where id = $1`, [id, a.proposalId]); await record(c, "cx_expiry_case", id); await hist(c, id, by); return { ok: true }; });
    }
    case "criteria": {
      if (row.status !== "proposed") throw new ApiError(409, "criteria_fixed_after_decision");
      return tx(async (c) => { await c.query(`update cx_expiry_cases set criteria = criteria || $2::jsonb where id = $1`, [id, JSON.stringify(a.criteria)]); await record(c, "cx_expiry_case", id); await hist(c, id, by); return { ok: true }; });
    }
    case "declare_obligations":
      return tx(async (c) => { await c.query(`update cx_expiry_cases set obligations_declared = true where id = $1`, [id]); await hist(c, id, by); return { ok: true }; });
    case "runoff":
      if (a.until <= new Date()) throw new ApiError(422, "runoff_until_in_past");
      return tx(async (c) => { await c.query(`update cx_expiry_cases set runoff_funding = $2, runoff_until = $3 where id = $1`, [id, a.funding, a.until]); await hist(c, id, by); return { ok: true }; });
    case "obligation": {
      const r = await q1<{ id: string }>(`insert into cx_obligations (case_id, kind, description, holder, updated_by) values ($1,$2,$3,$4,$5) returning id`, [id, a.kind, a.description, a.holder, meId]);
      return r!;
    }
    case "resolve_obligation": {
      if (a.status === "replaced_equivalent" && a.holderAccepted !== true) throw new ApiError(422, "holder_must_accept_replacement", "A replacement counts only when the holder accepts it as equivalent.");
      const r = await q(`update cx_obligations set status = $3, resolution = $4, holder_accepted = $5, updated_by = $6, updated_at = now() where id = $1 and case_id = $2 and status = 'outstanding' returning id`,
        [a.obligationId, id, a.status, a.resolution, a.holderAccepted ?? null, meId]);
      if (!r.length) throw new ApiError(404, "not_found");
      return { ok: true };
    }
    case "object": {
      const r = await q1<{ id: string }>(`insert into cx_expiry_objections (case_id, author_id, grounds) values ($1,$2,$3) returning id`, [id, meId, a.grounds]);
      await audit({ actorId: userId, orgId: null, action: "cx.expiry.object", targetType: "cx_expiry_case", targetId: id });
      return r!;
    }
    case "resolve_objection": {
      if (row.created_by === meId) throw new ApiError(403, "proposer_cannot_resolve_objections");
      const r = await q(`update cx_expiry_objections set status = $3, resolution = $4, resolved_by = $5 where id = $1 and case_id = $2 and status = 'open' and author_id is distinct from $5 returning id`,
        [a.objectionId, id, a.status, a.resolution, meId]);
      if (!r.length) throw new ApiError(409, "cannot_resolve", "Only an open objection, and not by its author.");
      if (a.status === "upheld") {
        // An upheld objection sends a proposed case back to rejected; in transition or run-off it blocks until resolved by a new decision.
        if (row.status === "proposed") await tx(async (c) => { await c.query(`update cx_expiry_cases set status = 'rejected' where id = $1`, [id]); await hist(c, id, { ...by, to: "rejected" }); });
      }
      return { ok: true };
    }
    case "retention": {
      const r = await q1<{ id: string }>(`insert into cx_retention_plans (case_id, record_class, permission_basis, custodian, retain_until, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
        [id, a.recordClass, a.permissionBasis, a.custodian, a.retainUntil, meId]);
      return r!;
    }
    case "recourse_test": {
      // §9: an independently tested channel of recourse. The member who opened the case does not test it.
      if (row.created_by === meId) throw new ApiError(403, "tester_must_be_independent");
      const r = await q1<{ id: string }>(`insert into cx_recourse_tests (case_id, phase, channel, worked, note, tested_by) values ($1,$2,$3,$4,$5,$6) returning id`, [id, a.phase, a.channel, a.worked, a.note, meId]);
      return r!;
    }
  }
}

// ---------- §8 falsification gates ----------

export async function addGateReport(meId: string, userId: string, g: In<typeof GateReportSchema>) {
  if (g.status === "met" && !g.evidence) throw new ApiError(422, "met_requires_evidence");
  const inst = await institution(g.institutionCode);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into cx_gate_reports (institution_id, gate, status, finding, uncertainty, helped, harmed, displaced, evidence, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [inst.id, g.gate, g.status, g.finding, g.uncertainty, g.helped ?? null, g.harmed ?? null, g.displaced ?? null, g.evidence, meId]);
    await record(c, "cx_gate_report", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "cx.gate.report", targetType: "cx_gate_report", targetId: rows[0].id, detail: { gate: g.gate, status: g.status } }, c);
    return rows[0];
  });
}

export async function gateView(code: string) {
  const inst = await institution(code);
  const reports = await q<GateReport & { id: string; finding: string; uncertainty: string; evidence: string | null; data_kind: string; author: string | null }>(
    `select g.id, g.gate, g.status, g.finding, g.uncertainty, g.helped, g.harmed, g.displaced, g.evidence, g.data_kind, g.created_at, p.handle author
       from cx_gate_reports g left join rcs_profiles p on p.id = g.created_by where g.institution_id = $1 order by g.created_at`, [inst.id]);
  return { institution: inst, summary: gateSummary(reports), reports };
}
