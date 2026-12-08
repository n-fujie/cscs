import { z } from "zod";
import {
  ASSIGNMENT_ACTIONS, BEARER_KINDS, CLAIM_KINDS, EVENT_KINDS, FLOORS, HAZARDS, PARTICIPATION_ACTIONS, PATTERNS, POLICIES, TEST_KINDS,
} from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const code = z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/);
const date = z.coerce.date();
const num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const dataKind = z.enum(["synthetic", "fictional"]).default("synthetic");
/** A list given as an array or as comma-separated text (forms); blank or null means empty. */
const list = (max: number) => z.union([z.array(z.string().trim().min(1).max(80)), z.string().max(2000).transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))])
  .nullish().transform((v) => v ?? []).pipe(z.array(z.string().min(1).max(80)).max(max));

export const ProblemSchema = z.object({
  code,
  title: text(200),
  question: text(4000),
  budget: num(0, 1_000_000),
  intervalStart: date,
  intervalEnd: date,
  authority: text(500),
  policy: z.enum(POLICIES).default("integration_first"),
  contractCode: code.optional().nullable(),
  dataKind,
});

export const OperationSchema = z.object({
  code,
  title: text(200),
  patterns: z.array(z.enum(PATTERNS)).min(1).max(PATTERNS.length),
  inputContract: text(2000),
  outputContract: text(2000),
  failureConditions: text(2000),
  caps: list(8).pipe(z.array(z.string()).min(1)),
  duration: z.coerce.number().int().min(1).max(1000),
  dependsOn: list(20),
  replicates: opt(60),
  hazard: z.enum(HAZARDS).default("none"),
  exploratory: z.boolean().nullable().default(false).transform((v) => !!v),
  dataKind,
});

export const OperationActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("validate"), validUntil: date, evidence: text(2000) }),
  z.object({ action: z.literal("revalidate"), reason: text(1000) }),
  z.object({ action: z.literal("cancel"), reason: text(1000) }),
  z.object({ action: z.literal("retire"), residualFunctions: text(2000), reason: text(1000) }),
]);

export const BearerSchema = z.object({
  code,
  name: text(200),
  kind: z.enum(BEARER_KINDS),
  owner: text(200),
  failureDomains: list(10),
  capacity: num(0.01, 10_000),
  costPerUnit: num(0, 10_000),
  resourceCode: code.optional().nullable(),
  dataKind,
});

export const CapabilitySchema = z.object({
  cap: z.string().trim().regex(/^[a-z][a-z0-9_:.-]{1,60}$/),
  claimKind: z.enum(CLAIM_KINDS).default("ordinary"),
  description: text(2000),
  validUntil: date.optional().nullable(),
});

export const CapabilityTestSchema = z.object({
  kind: z.enum(TEST_KINDS),
  outcome: z.enum(["pass", "fail"]),
  evidence: text(4000),
});

export const JoinSchema = z.object({ bearerId: z.uuid() });

export const ParticipationActionSchema = z.object({
  action: z.enum(PARTICIPATION_ACTIONS),
  reason: text(1000),
});

export const RoundSchema = z.object({ policy: z.enum(POLICIES).optional().nullable() });

export const AssignmentActionSchema = z.object({
  action: z.enum(ASSIGNMENT_ACTIONS),
  note: opt(2000),
  approvalProposalId: z.uuid().optional().nullable(),
  bearerId: z.uuid().optional().nullable(),
});

export const EventSchema = z.object({
  kind: z.enum(EVENT_KINDS),
  problemId: z.uuid().optional().nullable(),
  fields: z.record(z.string().max(60), z.string().max(2000)).default({}),
  evidence: opt(4000),
  dataKind,
});

export const ReviewSchema = z.object({
  justified: z.enum(["yes", "partly", "no"]),
  reasons: text(4000),
});

export const ContractSchema = z.object({
  code,
  policy: z.enum(POLICIES),
  criteria: text(4000),
  evidence: text(4000),
  affected: text(2000),
  resourceConsequences: text(2000),
  trialDays: z.coerce.number().int().min(1).max(90),
});

/** Accepts {backlog, verified, rightsViolations}, or form keys ending in Backlog / Verified / Rights. */
const side = z.preprocess((v) => {
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  const pick = (re: RegExp) => Object.entries(o).find(([k]) => re.test(k))?.[1];
  return { backlog: pick(/backlog$/i), verified: pick(/verified$/i), rightsViolations: pick(/(rights|rightsViolations)$/i) };
}, z.object({ backlog: z.coerce.number().int().min(0), verified: z.coerce.number().int().min(0), rightsViolations: z.coerce.number().int().min(0) }));

export const ContractActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cross_version"), workload: text(1000), incumbent: side, successor: side }),
  z.object({ action: z.literal("probe"), witness: text(200), witnessed: z.boolean(), requestRecognised: z.boolean(), challengeChangedSelection: z.boolean(), recordAvailable: z.boolean(), note: text(2000) }),
  z.object({ action: z.literal("floors"), floors: z.array(z.enum(FLOORS)).max(FLOORS.length), lostCapacities: text(2000) }),
  z.object({ action: z.literal("adopt"), proposalId: z.uuid() }),
  z.object({ action: z.literal("reject"), reason: text(1000) }),
]);
