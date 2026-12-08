import { z } from "zod";
import {
  AGENT_KINDS, CAPACITIES, CAPACITY_STATUSES, CHALLENGE_KINDS, CHALLENGE_OUTCOMES, EQUIVALENCE_CONDITIONS, PHASES, PROTECTION_MECHANISMS,
  RESISTANCE_MODES, RESPONSIBILITY_DISPOSITIONS, RESPONSIBILITY_RELATIONS, SHAPE_DISPOSITIONS, SUCCESSION_KINDS, TRI,
} from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const code = z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/);
const dataKind = z.enum(["constructed", "fictional", "observational"]).default("constructed");
const bool = z.union([z.boolean(), z.enum(["true", "false", "yes", "no", ""])]).transform((v) => v === true || v === "true" || v === "yes");
const triBool = z.union([z.boolean(), z.null(), z.enum(["true", "false", "unknown", ""])]).optional()
  .transform((v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : null));

/** No field here may carry a person score, an employment decision or an exclusion. Unknown keys are rejected. */
export const AgentSchema = z.strictObject({
  code, label: text(200), kind: z.enum(AGENT_KINDS), description: opt(2000), substrate: opt(200), dataKind,
});

export const SuccessionSchema = z.strictObject({
  code, kind: z.enum(SUCCESSION_KINDS),
  predecessor: code, successor: code,
  predecessorEvaluator: code.optional().nullable(), successorEvaluator: code.optional().nullable(),
  scope: text(2000), ruleVersion: text(100), dataKind,
});

export const ShapeSchema = z.strictObject({
  shape: text(500), ms: z.string().trim().regex(/^MS([0-9]|10)$/).optional().nullable().or(z.literal("").transform(() => null)),
  disposition: z.enum(SHAPE_DISPOSITIONS), evidence: opt(4000), reason: opt(2000),
});
export const CriteriaSchema = z.strictObject({
  oldCriterion: text(2000), newCriterion: text(2000), reason: text(2000), coverageGaps: text(2000), evidence: opt(4000),
  oldPassTransfers: bool.optional().default(false),
});
export const ResponsibilitySchema = z.strictObject({
  relation: z.enum(RESPONSIBILITY_RELATIONS), holder: text(300), phase: z.enum(PHASES), disposition: z.enum(RESPONSIBILITY_DISPOSITIONS),
  recordPreserved: bool.optional().default(true), currentCapacity: z.enum(TRI), authority: z.enum(TRI), evidence: opt(4000), reason: opt(2000),
});
export const CapacitySchema = z.strictObject({
  phase: z.enum(PHASES), capacity: z.enum(CAPACITIES), holder: text(300), status: z.enum(CAPACITY_STATUSES), evidence: opt(4000),
});
export const ChallengeSchema = z.strictObject({
  phase: z.enum(PHASES), kind: z.enum(CHALLENGE_KINDS), outcome: z.enum(CHALLENGE_OUTCOMES), description: text(2000), evidence: opt(4000),
});
export const EquivalenceSchema = z.strictObject({
  condition: z.enum(EQUIVALENCE_CONDITIONS), status: z.enum(["met", "not_met", "unresolved"]), ground: opt(2000),
});
export const DeclineSchema = z.strictObject({ body: text(300), alternativeRoute: text(2000) });
export const IndividuationSchema = z.strictObject({ signal: text(2000), jointOperation: text(2000) });
export const CloseIndividuationSchema = z.strictObject({ individuationId: z.uuid(), finding: text(4000) });
export const AdvanceSchema = z.strictObject({ to: z.enum(["handoff", "completed", "withdrawn"]) });

export const PART_SCHEMAS = {
  shapes: ShapeSchema, criteria: CriteriaSchema, responsibility: ResponsibilitySchema, capacities: CapacitySchema,
  challenges: ChallengeSchema, equivalence: EquivalenceSchema, declines: DeclineSchema, individuation: IndividuationSchema,
  "close-individuation": CloseIndividuationSchema, advance: AdvanceSchema,
} as const;
export type Part = keyof typeof PART_SCHEMAS;

export const ProtectionSchema = z.strictObject({
  code, mechanism: z.enum(PROTECTION_MECHANISMS), resistanceMode: z.enum(RESISTANCE_MODES),
  targetOperation: text(1000), actorCapability: text(1000), permittedIntervention: text(1000), referenceChallenge: text(1000),
  timeSupport: text(500), resourceCost: text(500), outcome: text(1000), fallback: text(1000), restorationTest: text(1000),
  correctionPath: text(1000), comparisonContract: opt(2000), bearer: text(300), regime: text(300),
  interventionFailed: bool.optional().default(false), intervenerHadRoute: triBool,
  contribution: z.enum(["supported", "contradicted", "unresolved"]).default("unresolved"), contributionEvidence: opt(4000), dataKind,
});
export const ProtectionChangeSchema = z.strictObject({ bearer: text(300), regime: text(300) });
