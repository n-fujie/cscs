import { z } from "zod";

const code = z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/);
const nb = z.union([z.boolean(), z.null(), z.enum(["true", "false", "unknown", ""])]).optional()
  .transform((v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : null));
const codes = z.union([z.array(code), z.string()]).transform((v) => (Array.isArray(v) ? v : v.split(/[\s,]+/).filter(Boolean)));

/** strictObject: a field naming a person, an employment decision or an exclusion is refused as unknown. */
export const SeriesSchema = z.strictObject({
  code, problemId: z.uuid(), contributorBearers: codes.pipe(z.array(code).min(1)), providerOwner: z.string().trim().min(1).max(200),
  essentialOps: codes.optional().default([]), floor: z.coerce.number().int().min(0).max(1000).default(1),
  relative: z.coerce.number().gt(0).max(1).default(0.95), window: z.coerce.number().int().min(1).max(24).default(3),
  dependenceTolerance: z.coerce.number().min(0).max(1).default(0.05),
  rdtStudyId: z.union([z.uuid(), z.literal("")]).optional().nullable().transform((v) => v || null),
  cdtStudyId: z.union([z.uuid(), z.literal("")]).optional().nullable().transform((v) => v || null),
});

export const StepSchema = z.strictObject({
  runRound: z.union([z.boolean(), z.enum(["true", "false"])]).optional().transform((v) => v === true || v === "true"),
  E: nb, I: nb, X: z.enum(["observed", "not_observed"]).optional().nullable(),
  basicProvisionFunded: nb, reserveAboveFloor: nb, repairRoute: nb, appealCompleted: nb, bindingAmendment: nb, consequentialChange: nb,
  privateReturnVeto: nb, upstreamDisplaced: nb,
});
