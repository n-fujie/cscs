import { z } from "zod";
import { CLAIM_KINDS, EXPIRY_RIVALS, FEATURES, FEATURE_STATUS, MS_LEVELS } from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optBool = z.union([z.literal(""), z.boolean(), z.enum(["yes", "no"])]).nullish().transform((v) => (v === "" || v == null ? null : v === true || v === "yes"));

export const InvestigationSchema = z.object({
  code: z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/),
  targetService: text(500), technologyContrast: text(500), task: text(500), intervalLabel: text(200), boundary: text(500),
  // 'hardware' is refused by the schema: no quantum processor is used, so nothing may be labelled as run on one.
  quantumExecution: z.enum(["none", "classical_simulation"]).default("none"),
  dataKind: z.enum(["constructed", "fictional"]).default("constructed"),
});

export const ClaimSchema = z.object({
  feature: z.enum(FEATURES), kind: z.enum(CLAIM_KINDS), status: z.enum(FEATURE_STATUS),
  ms: z.union([z.literal(""), z.enum(MS_LEVELS)]).nullish().transform((v) => (v ? v : null)),
  evidence: opt(2000), baseline: opt(1000), perturbation: opt(1000), renewedObservation: opt(1000), previousPositive: opt(1000), withdrawal: opt(1000),
  rivalsExcluded: z.array(z.enum(EXPIRY_RIVALS)).max(3).default([]),
});

export const DependencySchema = z.object({
  ms: z.enum(MS_LEVELS), description: text(1000), accessible: z.boolean().default(true),
  contractual: optBool, physicalNecessity: optBool,
  replaceable: z.enum(["yes", "no", "unresolved"]).default("unresolved"), sharedRoot: z.boolean().default(false),
  validUntil: opt(200), evidenceQuality: z.enum(["direct", "indirect", "stipulated", "unresolved"]).default("unresolved"), evidence: opt(2000),
});
