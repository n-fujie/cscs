import { z } from "zod";
import { BRIDGES, CANDIDATES, CANDIDATE_STATE, EVIDENCE_STATUS, LOSSES, MS_LEVELS, PROFILE, PROFILE_STATUS, REVIEW_OUTCOMES, WINDOWS } from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const date = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/);
const optDate = z.union([z.literal(""), date]).nullish().transform((v) => (v ? v : null));
const optTime = z.union([z.literal(""), z.string().datetime({ offset: true })]).nullish().transform((v) => (v ? v : null));
const uuid = z.uuid();

export const CaseSchema = z.object({
  code: z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/),
  operation: text(1000),
  endpoint: text(1000),
  boundary: text(1000),
  horizon: text(200),
  ruleVersion: text(200),
  // 'real' is legally disabled: refused by the schema before legal and safeguarding review.
  dataKind: z.enum(["constructed", "fictional"]).default("constructed"),
});

export const EvidenceSchema = z.object({
  ms: z.enum(MS_LEVELS), window: z.enum(WINDOWS), bridge: z.enum(BRIDGES), status: z.enum(EVIDENCE_STATUS),
  claim: text(2000), source: opt(1000), addressDomain: opt(500),
  sScale: opt(300), sSize: opt(300), sSpeed: opt(300), sStructure: opt(300), sSensitivity: opt(300),
  occurredAt: optTime, acquiredAt: optTime, verifiedAt: optTime,
  losses: z.array(z.enum(LOSSES)).max(LOSSES.length).default([]),
});

export const CandidateSchema = z.object({
  candidate: z.enum(CANDIDATES), state: z.enum(CANDIDATE_STATE),
  evidenceId: z.union([z.literal(""), uuid]).nullish().transform((v) => (v ? v : null)),
  note: opt(1000),
});

export const ProfileSchema = z.object({ dimension: z.enum(PROFILE), bearer: text(200), status: z.enum(PROFILE_STATUS), evidence: opt(2000) });

/** Scope and ground are free strings here so that refused attempts (a prohibited ground, basic support) can be kept. */
export const RestrictionSchema = z.object({
  channel: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,40}$/),
  scope: text(60), ground: text(60),
  evidence: opt(2000), authority: opt(300), decidedOffice: opt(200), concernsOffice: opt(200),
  alternativeRoute: opt(1000), victimSafety: opt(1000),
  reviewDue: date,
});

export const ReviewSchema = z.object({ outcome: z.enum(REVIEW_OUTCOMES), reviewerOffice: opt(200), reason: opt(2000), nextReviewDue: optDate });
export const FindingSchema = z.object({ status: z.enum(["supported", "contradicted", "unresolved"]), evidence: opt(2000) });
export const DeliverySchema = z.object({ kind: z.enum(["original", "substitute"]), adequacy: z.enum(["adequate", "inadequate", "unresolved"]), evidence: text(2000) });
export const ObligationSchema = z.object({ bearer: text(200), description: text(1000), dueOn: date });
export const FulfilSchema = z.object({ fulfilledOn: date, evidence: text(2000) });
export const LabQuerySchema = z.object({ seeds: z.coerce.number().int().min(1).max(8).default(4) });
