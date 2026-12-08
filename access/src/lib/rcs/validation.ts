import { z } from "zod";
import { ATTRIBUTION_RELATIONS, AUDIT_ASPECTS, AUDIT_CONCERNS, CLAIM_STATUSES, EVIDENCE_LEVELS, GHOST_CONDITIONS, GUARANTEE_KINDS, MSOI_INTERVALS, NORMATIVE_RELATIONS, OPPORTUNITY_KINDS, RDT_AXES, RELATION_ASPECTS, AI_EXTENTS, COMMENT_KINDS, CONTRIBUTION_TYPES, DIMENSIONS, ENTITY_KINDS, EVIDENCE_CLASSES, EVIDENCE_KINDS, OUTCOMES, PROPOSAL_KINDS, RELATIONS, REQUEST_KINDS, VISIBILITIES, WORK_KINDS } from "./constants";

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
export const Sha256 = z.string().trim().toLowerCase().regex(/^[0-9a-f]{64}$/, "sha256 must be 64 hex characters");
const url = z.string().trim().max(500).url().refine((u) => /^https?:\/\//i.test(u), "http(s) only").nullish().transform((v) => v ?? null);
const code = z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9-]{1,30}$/);

export const SignupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(12).max(200),
  displayName: text(80),
  handle: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/),
  affiliation: optText(160),
  inviteCode: z.string().trim().max(100).nullish().transform((v) => (v ? v : null)),
});

export const ProfileUpdateSchema = z.object({
  displayName: text(80),
  affiliation: optText(160),
  orcid: z.string().trim().regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/).nullish().or(z.literal("")).transform((v) => (v ? v : null)),
  bio: optText(1000),
});

export const VersionSchema = z.object({
  sha256: Sha256,
  byteSize: z.number().int().min(0).max(1e13).nullish().transform((v) => v ?? null),
  fileName: optText(200),
  note: optText(500),
});

export const WorkSchema = z.object({
  kind: z.enum(WORK_KINDS),
  title: text(300),
  summary: optText(4000),
  visibility: z.enum(VISIBILITIES),
  license: optText(200),
  externalUrl: url,
  doi: z.string().trim().regex(/^10\.\d{4,9}\/\S+$/).nullish().or(z.literal("")).transform((v) => (v ? v : null)),
  aiTraining: z.enum(["prohibited", "permitted"]).default("prohibited"),
  version: VersionSchema.nullish().transform((v) => v ?? null),
});

export const HashCheckSchema = z.object({ sha256: Sha256 });

export const ContributionSchema = z.object({
  contributorHandle: z.string().trim().toLowerCase().max(40).nullish().transform((v) => (v ? v : null)),
  contributorEntityId: z.string().uuid().nullish().transform((v) => v ?? null),
  contributorLabel: optText(160),
  ctype: z.enum(CONTRIBUTION_TYPES),
  description: text(2000),
}).refine((c) => [c.contributorHandle, c.contributorEntityId, c.contributorLabel].filter(Boolean).length <= 1, "one contributor only");

export const ContributionActionSchema = z.object({
  action: z.enum(["confirm", "dispute", "withdraw"]),
  reason: optText(2000),
});

export const EntitySchema = z.object({ kind: z.enum(ENTITY_KINDS), name: text(160), description: optText(1000) });

export const AiUsageSchema = z.object({ entityId: z.string().uuid(), purpose: text(1000), extent: z.enum(AI_EXTENTS) });

export const RelationSchema = z.object({ toWorkId: z.string().uuid(), relation: z.enum(RELATIONS), note: optText(1000) });

export const EvidenceSchema = z.object({
  contributionId: z.string().uuid().nullish().transform((v) => v ?? null),
  evidenceClass: z.enum(EVIDENCE_CLASSES),
  kind: z.enum(EVIDENCE_KINDS),
  description: text(4000),
  sha256: Sha256.nullish().or(z.literal("")).transform((v) => (v ? v : null)),
  reference: optText(500),
  acquisitionPath: text(1000),
  tsAuthority: optText(200),
  tsValue: z.string().datetime({ offset: true }).nullish().or(z.literal("")).transform((v) => (v ? v : null)),
  tsToken: optText(8000),
  visibility: z.enum(VISIBILITIES),
  supersedesId: z.string().uuid().nullish().transform((v) => v ?? null),
}).refine((e) => e.kind !== "timestamp_proof" || (e.tsAuthority && e.tsValue), { message: "timestamp proof needs authority and time", path: ["tsAuthority"] })
  .refine((e) => e.kind !== "original_hash" || e.sha256, { message: "original hash needs sha256", path: ["sha256"] });

export const WithdrawSchema = z.object({ reason: text(1000) });

export const RequestSchema = z.object({
  workId: z.string().uuid(),
  targetType: z.enum(["work", "evidence", "contribution", "attribution", "relation_claim"]),
  targetId: z.string().uuid(),
  kind: z.enum(REQUEST_KINDS),
  question: text(2000),
});

export const OwnerResponseSchema = z.object({ response: text(4000) });

export const VerificationSchema = z.object({
  outcome: z.enum(OUTCOMES),
  method: text(4000),
  coiDeclared: z.boolean(),
  coiStatement: optText(1000),
  correctsId: z.string().uuid().nullish().transform((v) => v ?? null),
}).refine((v) => !v.coiDeclared || v.coiStatement, { message: "describe the conflict of interest", path: ["coiStatement"] });

export const VerificationActionSchema = z.object({ action: z.enum(["withdraw"]), reason: text(1000) });
export const ObjectionSchema = z.object({ grounds: text(4000) });
export const ResolveSchema = z.object({ decision: z.enum(["upheld", "dismissed"]), resolution: text(4000) });

export const CreditDisputeSchema = z.object({ dimension: z.enum(DIMENSIONS), grounds: text(4000) });

export const ProposalSchema = z.object({
  kind: z.enum(PROPOSAL_KINDS),
  targetCode: code,
  title: text(200),
  proposedBody: optText(8000),
  reason: text(4000),
  impactAssessment: text(4000),
  proposedParams: z.record(z.string(), z.number()).optional(),
}).refine((p) => p.kind === "retire" || p.proposedBody, { message: "proposed text is required", path: ["proposedBody"] });

export const CommentSchema = z.object({ kind: z.enum(COMMENT_KINDS), body: text(4000), respondsTo: z.string().uuid().nullish().transform((v) => v ?? null) })
  .refine((c) => c.kind !== "response" || c.respondsTo, { message: "a response must name the comment it answers", path: ["respondsTo"] });

export const VoteSchema = z.object({ choice: z.enum(["yes", "no", "abstain"]), affected: z.boolean().default(false) });

export const DeleteAccountSchema = z.object({ confirm: z.literal("DELETE") });

// ---------- Phase 2 ----------

const uuidOrNull = z.string().uuid().nullish().transform((v) => v ?? null);
const isoDate = z.string().datetime({ offset: true });

export const AttributionSchema = z.object({
  relation: z.enum(ATTRIBUTION_RELATIONS),
  holderHandle: z.string().trim().toLowerCase().max(40).nullish().transform((v) => (v ? v : null)),
  holderEntityId: uuidOrNull,
  holderLabel: optText(160),
  description: text(2000),
  basis: text(4000),
  ruleReference: optText(1000),
  msoiInterval: z.enum(MSOI_INTERVALS).nullish().transform((v) => v ?? null),
}).refine((a) => [a.holderHandle, a.holderEntityId, a.holderLabel].filter(Boolean).length === 1, "exactly one holder")
  .refine((a) => !(NORMATIVE_RELATIONS as readonly string[]).includes(a.relation) || a.ruleReference, { message: "this relation needs the law, contract or institutional rule it rests on", path: ["ruleReference"] });

export const RelationClaimSchema = z.object({ toWorkId: z.string().uuid(), aspect: z.enum(RELATION_ASPECTS), basis: text(4000) });

export const AuditSchema = z.object({
  workId: uuidOrNull,
  concern: z.enum(AUDIT_CONCERNS),
  respondentHandle: z.string().trim().toLowerCase().max(40).nullish().transform((v) => (v ? v : null)),
  respondentEntityId: uuidOrNull,
  respondentLabel: optText(160),
  summary: text(4000),
  ghostConditions: z.array(z.enum(GHOST_CONDITIONS)).max(6).default([]),
}).refine((a) => [a.respondentHandle, a.respondentEntityId, a.respondentLabel].filter(Boolean).length <= 1, "one respondent at most");

export const AuditActionSchema = z.object({ action: z.enum(["start_review", "withdraw", "consent_publication", "publish", "close"]) });
export const AuditReviewerSchema = z.object({ coiDeclared: z.boolean(), coiStatement: optText(1000) })
  .refine((v) => !v.coiDeclared || v.coiStatement, { message: "describe the conflict of interest", path: ["coiStatement"] });
export const AuditItemSchema = z.object({
  kind: z.enum(["evidence", "counterevidence", "response", "correction", "finding", "objection", "objection_decision"]),
  aspect: z.enum(AUDIT_ASPECTS).nullish().transform((v) => v ?? null),
  findingStatus: z.enum(CLAIM_STATUSES).nullish().transform((v) => v ?? null),
  evidenceLevel: z.enum(EVIDENCE_LEVELS).nullish().transform((v) => v ?? null),
  body: text(8000),
  respondsTo: uuidOrNull,
}).refine((i) => i.kind !== "finding" || (i.aspect && i.findingStatus && i.evidenceLevel), { message: "a finding needs aspect, status and evidence level", path: ["aspect"] })
  .refine((i) => !["objection_decision", "response"].includes(i.kind) || i.respondsTo, { message: "say which item this answers", path: ["respondsTo"] });

export const OpportunitySchema = z.object({
  kind: z.enum(OPPORTUNITY_KINDS),
  title: text(200),
  description: text(4000),
  providerEntityId: uuidOrNull,
  capacity: z.number().int().min(1).max(1000),
  requiredStates: z.array(z.enum(DIMENSIONS)).max(7).default([]),
  acceptsGuarantee: z.boolean().default(true),
  acceptsAssistance: z.boolean().default(true),
  accessConditions: optText(2000),
  closesAt: isoDate,
  termDays: z.number().int().min(1).max(3650).nullish().transform((v) => v ?? null),
  newcomerPlaces: z.number().int().min(0).max(1000).default(0),
  guaranteePlaces: z.number().int().min(0).max(1000).nullish().transform((v) => v ?? null),
  allocation: z.enum(["first_come", "lottery"]).default("first_come"),
}).refine((o) => o.newcomerPlaces <= o.capacity, { message: "newcomer places cannot exceed capacity", path: ["newcomerPlaces"] });
export const CapacitySchema = z.object({ capacity: z.number().int().min(1).max(1000), reason: text(1000) });
export const OpportunityActionSchema = z.object({ action: z.enum(["pause", "reopen", "close", "draw"]) });
export const JoinSchema = z.object({
  path: z.enum(["eligibility", "guarantee", "assistance"]),
  guaranteeId: uuidOrNull,
  assistantHandle: z.string().trim().toLowerCase().max(40).nullish().transform((v) => (v ? v : null)),
});
export const ParticipationActionSchema = z.object({ action: z.enum(["activate", "pause", "resume", "leave", "rejoin", "decline"]), note: optText(1000) });

export const GuaranteeSchema = z.object({
  opportunityId: uuidOrNull,
  kind: z.enum(GUARANTEE_KINDS),
  purpose: text(2000),
  scope: text(4000),
  days: z.number().int().min(1).max(730),
});
export const PledgeSchema = z.object({ commitment: text(2000), hoursPerMonth: z.number().int().min(0).max(160).nullish().transform((v) => v ?? null), replacesId: uuidOrNull });
export const PledgeWithdrawSchema = z.object({ reason: text(1000) });

export const RdtSchema = z.object({
  axis: z.enum(RDT_AXES),
  context: text(500),
  institution: optText(200),
  status: z.enum(CLAIM_STATUSES),
  evidenceLevel: z.enum(EVIDENCE_LEVELS),
  description: text(4000),
  statedReason: optText(2000),
  occurredAt: isoDate.nullish().transform((v) => v ?? null),
  visibility: z.enum(["private", "members"]).default("private"),
}).refine((r) => r.axis !== "actual_exclusion" || r.status !== "supported" || (r.evidenceLevel === "A_documented" && r.occurredAt), {
  message: "a supported exclusion needs a documented event with its date", path: ["evidenceLevel"],
});

export const InviteSchema = z.object({ note: optText(200) });
export const SimulationSchema = z.object({
  seeds: z.number().int().min(2).max(50).default(12),
  researchers: z.number().int().min(50).max(2000).default(400),
  periods: z.number().int().min(6).max(60).default(24),
  sweep: z.enum(["none", "collusion", "substitutability", "record_noise", "guarantor_capacity", "guarantor_burden", "recognition", "allocation", "scarcity", "supermajority", "exclusion", "entry", "rule_method"]).default("none"),
  // environment: applied to every condition alike
  slotsShare: z.number().min(0.05).max(1).nullish(),
  allocation: z.enum(["rank", "lottery", "weighted_lottery", "priority_newcomer"]).nullish(),
  ruleMethod: z.enum(["simple_majority", "supermajority", "affected_consent", "minority_protection", "trial_sunset", "independent_review", "gradual", "auto_expiry", "revocable_delegation", "emergency_limited"]).nullish(),
  collusion: z.number().min(0).max(0.9).nullish(),
  guarantorHoursPerPledge: z.number().min(0).max(40).nullish(),
  recognitionRate: z.number().min(0).max(1).nullish(),
  substitutability: z.number().min(0).max(1).nullish(),
  discardRate: z.number().min(0).max(1).nullish(),
  institutionalExclusion: z.number().min(0).max(0.5).nullish(),
  entryRate: z.number().min(0).max(0.2).nullish(),
  analyses: z.array(z.enum(["placebo", "ablation", "ruleMethods", "allocation", "adverse"])).max(5).default(["placebo", "ablation"]),
  factorial: z.array(z.enum(["explanation", "expiration", "preservation", "guarantee", "ruleRevision", "assistance", "newcomerQuota", "resourceAddition"])).max(4).default([]),
});

// ---------- Phase 2.1 ----------

const MSOI_LABELS = ["MS0", "MS1", "MS2", "MS3", "MS4", "MS5", "MS6", "MS7", "MS8", "MS9", "MS10"] as const;
export const MsoiAnnotationSchema = z.object({
  sourceKind: z.enum(["work", "evidence", "attribution", "relation_claim"]),
  sourceId: z.string().uuid(),
  question: text(1000),
  target: text(1000),
  targetBoundary: text(2000),
  labels: z.array(z.enum(MSOI_LABELS)).max(11).default([]).transform((xs) => [...new Set(xs)]),
  primaryLabel: z.enum(MSOI_LABELS).nullish().transform((v) => v ?? null),
  status: z.enum(["assigned", "no_useful_label", "unresolved", "not_applicable"]),
  basis: optText(4000),
  alternatives: z.array(z.enum(MSOI_LABELS)).max(11).default([]),
  confidence: z.enum(["low", "medium", "high"]).nullish().transform((v) => v ?? null),
  blind: z.boolean().default(false),
  supersedesId: uuidOrNull,
});
const dir = z.enum(["from_to", "to_from", "both", "none", "unknown"]).default("unknown");
export const MsoiLinkSchema = z.object({
  fromId: z.string().uuid(),
  toId: z.string().uuid(),
  relation: z.enum(["constitution", "signal_transmission", "causal_contribution", "representation", "normative_qualification", "institutional_execution"]),
  temporalOrder: z.enum(["from_first", "to_first", "overlapping", "unknown"]).default("unknown"),
  inferenceDirection: dir,
  materialInfluence: dir,
  authorizationDirection: dir,
  status: z.enum(CLAIM_STATUSES).default("unresolved"),
  testDescription: optText(2000),
  detectionLimit: optText(1000),
  evidence: optText(4000),
}).refine((l) => l.fromId !== l.toId, { message: "a link needs two different annotations", path: ["toId"] });

export const GuarantorActivitySchema = z.object({
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hours: z.number().min(0).max(744),
  resources: optText(1000),
  resourceUnits: z.number().min(0).max(100000).nullish().transform((v) => v ?? null),
  verificationTasks: z.number().int().min(0).max(1000).default(0),
  note: optText(2000),
}).refine((a) => a.periodEnd >= a.periodStart, { message: "the period ends before it starts", path: ["periodEnd"] });
export const AcknowledgeSchema = z.object({ note: optText(1000) });
export const RestSchema = z.object({ days: z.number().int().min(0).max(365) });

export const DependencySchema = z.object({
  workId: uuidOrNull,
  resourceKind: z.enum(["material", "compute", "equipment", "facility", "data", "energy", "institution", "funding_owner", "platform_owner"]),
  provider: optText(200),
  description: text(4000),
  materialNeed: z.enum(["needed", "reduced", "not_needed", "unknown"]),
  ownerDependence: z.enum(["owner_decides", "negotiated", "shared_governance", "self_governed", "not_applicable", "unknown"]),
  substitutes: optText(2000),
  evidenceLevel: z.enum(EVIDENCE_LEVELS),
  visibility: z.enum(["private", "members"]).default("private"),
  observedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().transform((v) => v ?? null),
});

export const TimestampCheckSchema = z.object({ token: z.string().trim().max(20000).nullish().transform((v) => (v ? v : null)) });
export const EmailTokenSchema = z.object({ token: z.string().trim().min(10).max(200) });
export const ConsentSchema = z.object({
  version: z.string().trim().max(40),
  scopes: z.object({ records: z.literal(true), verification: z.literal(true), research: z.boolean().default(false) }),
});
export const CheckpointVerifySchema = z.object({ seq: z.number().int().min(1), headHash: Sha256, entries: z.number().int().min(1) });
