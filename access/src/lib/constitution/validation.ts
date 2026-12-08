import { z } from "zod";
import { BEARERS, DISPOSITIONS, GATES, GATE_STATUSES, MANDATE_FUNCTIONS, REGISTERS, RESOURCE_KINDS, RESOURCE_RIGHTS, RETENTION_CRITERIA, THRESHOLD_KINDS, TIME_CATEGORIES } from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const code = z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/);
const date = z.coerce.date();

export const AttestationSchema = z.object({
  register: z.enum(REGISTERS),
  subjectRef: text(200),
  claim: text(2000),
  scope: text(1000),
  authority: text(500),
  validUntil: date.optional().nullable(),
  disposition: z.enum(DISPOSITIONS),
  evidence: opt(4000),
  dispositionReason: opt(2000),
  fields: z.record(z.string().max(60), z.union([z.string().max(500), z.number(), z.boolean()])).default({}),
});

export const ReferenceSchema = z.object({
  attestationId: z.uuid(),
  toRegister: z.enum(REGISTERS),
  kind: text(60),
  purpose: text(1000),
});

export const MandateSchema = z.object({
  proposalId: z.uuid(),
  holderHandle: text(40),
  function: z.enum(MANDATE_FUNCTIONS),
  scope: text(1000),
  institutionCode: code,
  days: z.coerce.number().int().min(1).max(365),
});

export const ResourceSchema = z.object({
  code,
  name: text(200),
  kind: z.enum(RESOURCE_KINDS),
  unit: text(40),
  physicalRef: text(200),
  institutionCode: code,
});

export const CertificateSchema = z.object({
  periodStart: date,
  periodEnd: date,
  available: z.coerce.number().min(0).max(1e12),
  verifiedBy: text(200),
  method: text(1000),
  staleAfter: date,
});

export const CommitmentSchema = z.object({
  periodStart: date,
  amount: z.coerce.number().positive().max(1e12),
  purpose: text(1000),
  opportunityRef: opt(200),
  ruleVersion: opt(60),
  idempotencyKey: text(120),
  // The pseudonymous channel that executes a draw on a financial pool (Book IV restrictions attach to channels).
  channel: z.string().regex(/^[a-z0-9][a-z0-9-]{1,40}$/).optional().nullable().transform((v) => v ?? null),
});

export const CommitmentActionSchema = z.object({ action: z.enum(["release", "discharge"]), note: text(1000) });

export const RightSchema = z.object({
  right: z.enum(RESOURCE_RIGHTS),
  holder: text(200),
  scope: text(1000),
  proposalId: z.uuid(),
  validUntil: date.optional().nullable(),
});

export const SuspensionSchema = z.object({
  operation: text(500),
  unsafeEvidence: text(4000),
  survivingRoute: text(2000),
  reviewInDays: z.coerce.number().int().min(1).max(14),
});

export const StudySchema = z.object({
  kind: z.enum(THRESHOLD_KINDS),
  title: text(300),
  boundary: text(2000),
  subject: text(1000),
  taskPanel: opt(2000),
  horizon: text(200),
  disruptions: opt(2000),
  alternatives: opt(2000),
  scope: z.enum(["local", "wider"]).default("local"),
  dataKind: z.enum(["constructed", "observational"]).default("constructed"),
  industry: opt(60),
});

export const FindingSchema = z.object({
  register: text(10),
  disposition: z.enum(DISPOSITIONS),
  experiment: text(1000),
  evidence: opt(4000),
  reason: opt(2000),
});

export const TimeEntrySchema = z.object({
  account: text(120),
  phase: z.enum(["before", "after"]),
  category: z.enum(TIME_CATEGORIES),
  bearer: z.enum(BEARERS),
  hours: z.coerce.number().min(0).max(10000),
  supportAdequate: z.boolean().optional().nullable(),
  outputRequired: z.boolean().optional().nullable(),
  note: opt(1000),
});

// A plain string (from a form) states how the criterion is retained.
const criterion = z.union([z.object({ retained: z.boolean(), how: text(2000) }), text(2000).transform((how) => ({ retained: true, how }))]);
export const ExpiryCaseSchema = z.object({
  institutionCode: code,
  kind: z.enum(["retire", "transform", "replace"]),
  successorCode: code.optional().nullable(),
  successorDescription: opt(2000),
  reason: text(4000),
  criteria: z.partialRecord(z.enum(RETENTION_CRITERIA), criterion).default({}),
  proposalId: z.uuid().optional().nullable(),
  objectionDays: z.coerce.number().int().min(14).max(180).default(30),
});

export const ExpiryActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("advance") }),
  z.object({ action: z.literal("withdraw"), reason: text(2000) }),
  z.object({ action: z.literal("link_proposal"), proposalId: z.uuid() }),
  z.object({ action: z.literal("criteria"), criteria: z.partialRecord(z.enum(RETENTION_CRITERIA), criterion) }),
  z.object({ action: z.literal("declare_obligations") }),
  z.object({ action: z.literal("runoff"), funding: text(2000), until: date }),
  z.object({ action: z.literal("obligation"), kind: z.enum(["guarantee", "reservation", "appeal", "record_custody", "service", "research_claim", "other"]), description: text(2000), holder: text(200) }),
  z.object({ action: z.literal("resolve_obligation"), obligationId: z.uuid(), status: z.enum(["discharged", "replaced_equivalent", "resolved_by_process"]), resolution: text(2000), holderAccepted: z.boolean().optional().nullable() }),
  z.object({ action: z.literal("object"), grounds: text(4000) }),
  z.object({ action: z.literal("resolve_objection"), objectionId: z.uuid(), status: z.enum(["upheld", "dismissed"]), resolution: text(2000) }),
  z.object({ action: z.literal("retention"), recordClass: text(200), permissionBasis: text(1000), custodian: text(200), retainUntil: date }),
  z.object({ action: z.literal("recourse_test"), phase: z.enum(["before", "during", "after"]), channel: text(300), worked: z.boolean(), note: text(2000) }),
]);

export const GateReportSchema = z.object({
  institutionCode: code,
  gate: z.enum(GATES),
  status: z.enum(GATE_STATUSES),
  finding: text(4000),
  uncertainty: text(2000),
  helped: z.coerce.number().int().min(0).optional().nullable(),
  harmed: z.coerce.number().int().min(0).optional().nullable(),
  displaced: z.coerce.number().int().min(0).optional().nullable(),
  evidence: opt(4000),
});
