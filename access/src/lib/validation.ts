import { z } from "zod";
import { isIsoDate } from "@/lib/clocks";

const isoDate = z.string().refine(isIsoDate, "invalid date (YYYY-MM-DD)");
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).optional().nullable().transform((v) => (v ? v : null));
const optDate = isoDate.optional().nullable().transform((v) => v ?? null);
const yen = z.number().int().nonnegative().max(1_000_000_000_000);
const dedupeToken = z.string().min(16).max(128).regex(/^[A-Za-z0-9_-]+$/);

export const LoginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200) });

export const SurveySchema = z.object({
  token: dedupeToken,
  consent: z.literal(true),
  answers: z.object({
    refusalCount: z.number().int().min(0).max(3),
    reasonGiven: z.number().int().min(0).max(2),
    factors: z.array(z.number().int().min(0).max(7)).max(8).transform((a) => [...new Set(a)].sort()),
    outcome: z.number().int().min(0).max(4),
    unnecessaryDocs: z.number().int().min(0).max(2),
    area: optText(40),
  }),
});

export const ReportSchema = z.object({
  token: dedupeToken,
  kind: z.enum(["repeated_refusal", "unnecessary_document", "rule_change", "other"]),
  area: optText(40),
  body: text(2000).min(10),
});

export const DemoRequestSchema = z.object({
  token: dedupeToken,
  orgName: text(200).min(1),
  orgType: z.enum(["housing_support", "property_manager", "guarantor", "municipality", "research", "other"]),
  contactName: text(100).min(1),
  contactEmail: z.string().trim().email().max(254),
  message: optText(2000),
  consent: z.literal(true),
});

export const AppealDraftSchema = z.object({
  lang: z.enum(["ja", "en"]),
  type: z.enum(["reason_inquiry", "credit_correction", "re_review", "alternative_documents"]),
  polish: z.boolean().default(false),
  fields: z.object({
    recipient: text(200).default(""),
    applicationDate: isoDate.optional(),
    refusalDate: isoDate.optional(),
    property: text(200).optional(),
    facts: text(3000).optional(),
    alternatives: text(1500).optional(),
    requestedBy: isoDate.optional(),
  }),
});

export const CaseCreateSchema = z
  .object({
    refCode: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, "letters, digits, - and _ only"),
    screeningBody: optText(200),
    appliedOn: optDate,
    refusedOn: optDate,
    reasonStatus: z.enum(["stated", "unknown", "not_disclosed"]).default("unknown"),
    refusalReason: optText(1000),
    documentsRequested: optText(1000),
    reReview: z.enum(["yes", "no", "unknown"]).default("unknown"),
    appealType: z.enum(["information_error", "procedure", "alternative_conditions", "screening_rule"]).optional().nullable(),
  })
  .refine((c) => !(c.appliedOn && c.refusedOn) || c.refusedOn >= c.appliedOn, { message: "refusedOn must not be before appliedOn", path: ["refusedOn"] })
  .refine((c) => c.reasonStatus === "stated" || !c.refusalReason, { message: "a reason text is only allowed when a reason was stated", path: ["refusalReason"] });

export const CasePatchSchema = z.object({
  version: z.number().int().positive(),
  status: z.enum(["open", "housed", "closed"]).optional(),
  screeningBody: optText(200),
  reasonStatus: z.enum(["stated", "unknown", "not_disclosed"]).optional(),
  refusalReason: optText(1000),
  documentsRequested: optText(1000),
  reReview: z.enum(["yes", "no", "unknown"]).optional(),
  appealType: z.enum(["information_error", "procedure", "alternative_conditions", "screening_rule"]).optional().nullable(),
  correctionStatus: z.enum(["none", "requested", "corrected", "rejected"]).optional(),
  movedInOn: optDate,
  retained30: z.enum(["pending", "yes", "no"]).optional(),
  retained90: z.enum(["pending", "yes", "no"]).optional(),
});

export const STAGES = [
  "evidence_submitted_at",
  "reason_acknowledged_at",
  "decision_revised_at",
  "remedy_executed_at",
  "material_access_restored_at",
] as const;
export type Stage = (typeof STAGES)[number];

export const StageSchema = z.object({ version: z.number().int().positive(), stage: z.enum(STAGES), done: z.boolean() });

export const DeadlineSchema = z.object({
  kind: z.enum(["eviction", "application", "re_review", "property_hold", "emergency_support", "credit_update", "other"]),
  dueOn: isoDate,
  note: optText(500),
});
export const DeadlineOutcomeSchema = z.object({ outcome: z.enum(["pending", "met", "missed"]) });

export const HoldRequestSchema = z.object({ propertyLabel: text(120).min(1), holdUntil: isoDate });
export const HoldDecisionSchema = z.object({ decision: z.enum(["approved", "rejected", "released"]) });

export const GuarantorSchema = z
  .object({
    name: text(120).min(1),
    capTotalYen: yen.min(1),
    capPerCaseYen: yen.min(1),
    termMonths: z.number().int().min(1).max(120),
    reserveYen: yen.default(0),
  })
  .refine((g) => g.capPerCaseYen <= g.capTotalYen, { message: "per-case cap must not exceed total cap", path: ["capPerCaseYen"] });

export const AllocationSchema = z.object({
  guarantorId: z.string().uuid(),
  caseId: z.string().uuid(),
  amountYen: yen.min(1),
  termEnd: isoDate,
  idempotencyKey: dedupeToken,
});
export const AllocationUpdateSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("release") }),
  z.object({ action: z.literal("claim"), claimYen: yen }),
]);

export const CostSchema = z.object({
  caseId: z.string().uuid().optional().nullable(),
  kind: z.enum(["funding", "loss", "fee", "support", "benefit"]),
  amountYen: yen,
  providedBy: optText(200),
  borneBy: optText(200),
  benefited: optText(200),
  decisionHolder: optText(200),
  newDependency: optText(500),
  persistenceCondition: optText(500),
});

export const GovernanceItemSchema = z.object({
  title: text(200).min(1),
  description: optText(3000),
  category: z.enum(["repeated_refusal", "unnecessary_document", "rule_change", "other"]),
});
export const GovernanceStepSchema = z.object({
  stage: z.enum(["proposal", "objection", "response", "authorization", "promise", "decision", "enforcement", "repair"]),
  note: optText(2000),
  actorLabel: optText(120),
});

export const MhegCreateSchema = z.object({
  subject: text(200).min(1), caseId: z.string().uuid().optional().nullable(),
  // Schedule C: a separate record for the screening decision and for any consequential decision of the fund.
  decisionKind: z.enum(["screening", "fund_consequential"]).default("screening"),
  treatment: optText(500), decisionDate: optDate, opportunity: optText(300), jurisdiction: optText(200), authority: optText(500),
});
export const MhegItemSchema = z.object({
  conditionNo: z.number().int().min(1).max(12),
  basis: z.enum(["current_law", "contract", "proposed_norm"]),
  status: z.enum(["established", "contradicted", "unestablished"]),
  criterion: optText(1000), responsible: optText(200), evidence: optText(2000), evidenceChallenge: optText(2000),
  nextReview: optDate, note: optText(1000),
});
export const MhegDeterminationSchema = z.object({ highImpact: z.boolean(), reason: text(2000).min(1) });
export const MhegClosingSchema = z.object({
  question: z.enum(["access", "rule", "next"]), answer: text(2000).min(1), answeredOn: isoDate,
});

export const MemberSchema = z.object({
  email: z.string().trim().email().max(254),
  displayName: text(100).min(1),
  role: z.enum(["org_admin", "caseworker", "viewer"]),
  password: z.string().min(12).max(200),
});
export const MemberInviteSchema = MemberSchema.omit({ password: true });
