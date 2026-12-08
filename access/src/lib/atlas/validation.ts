import { z } from "zod";
import { CLAIM_KINDS, EXPIRY_RIVALS, FEATURES, FEATURE_STATUS, MS_LEVELS } from "./core";
import { BRIDGE_KINDS, BRIDGE_STATUSES, CLOCKS, EXECUTIONS, FIVE_S_KEYS, LOSS_KINDS, SUBSTRATES, SUBSTRATE_OUTCOMES } from "./multiscale";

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

// Phase 11 §4. Five-S dimensions and clocks are separate fields: they are never combined into one value.
const msList = z.union([z.array(z.enum(MS_LEVELS)), z.enum(MS_LEVELS).transform((v) => [v])]).pipe(z.array(z.enum(MS_LEVELS)).min(1).max(11));
const fiveS = Object.fromEntries(FIVE_S_KEYS.map((k) => [`s_${k}`, opt(500)])) as Record<`s_${(typeof FIVE_S_KEYS)[number]}`, ReturnType<typeof opt>>;
const clocks = Object.fromEntries(CLOCKS.map((k) => [`clock_${k}`, opt(200)])) as Record<`clock_${(typeof CLOCKS)[number]}`, ReturnType<typeof opt>>;
export const RelationSchema = z.strictObject({
  fromShape: text(300), fromMs: msList, toShape: text(300), toMs: msList,
  kind: z.enum(BRIDGE_KINDS), status: z.enum(BRIDGE_STATUSES).default("unresolved"),
  coupling: opt(2000), changeTest: opt(2000), rival: opt(1000), addressDomain: opt(1000),
  ...fiveS, ...clocks,
  losses: z.array(z.enum(LOSS_KINDS)).max(7).default([]),
  documented: z.boolean().default(false),
});
export const SubstrateRunSchema = z.strictObject({
  feature: z.enum(FEATURES), task: text(500), substrate: z.enum(SUBSTRATES), execution: z.enum(EXECUTIONS), outcome: z.enum(SUBSTRATE_OUTCOMES).default("unresolved"),
  interval: text(200), disturbances: text(500), evidence: opt(2000), deviceEvidence: opt(1000), ethicsReference: opt(300), previousPositive: opt(1000),
  rivalsExcluded: z.array(z.enum(EXPIRY_RIVALS)).max(3).default([]),
});
