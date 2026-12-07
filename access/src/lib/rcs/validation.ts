import { z } from "zod";
import { AI_EXTENTS, COMMENT_KINDS, CONTRIBUTION_TYPES, DIMENSIONS, ENTITY_KINDS, EVIDENCE_CLASSES, EVIDENCE_KINDS, OUTCOMES, PROPOSAL_KINDS, RELATIONS, REQUEST_KINDS, VISIBILITIES, WORK_KINDS } from "./constants";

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
  targetType: z.enum(["work", "evidence", "contribution"]),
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
}).refine((p) => p.kind === "retire" || p.proposedBody, { message: "proposed text is required", path: ["proposedBody"] });

export const CommentSchema = z.object({ kind: z.enum(COMMENT_KINDS), body: text(4000), respondsTo: z.string().uuid().nullish().transform((v) => v ?? null) })
  .refine((c) => c.kind !== "response" || c.respondsTo, { message: "a response must name the comment it answers", path: ["respondsTo"] });

export const VoteSchema = z.object({ choice: z.enum(["yes", "no", "abstain"]) });

export const DeleteAccountSchema = z.object({ confirm: z.literal("DELETE") });
