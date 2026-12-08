import { z } from "zod";
import { ACCESS_STAGES } from "./core";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const AccessEventSchema = z.object({
  stage: z.enum(ACCESS_STAGES),
  occurredOn: isoDate,
  evidence: opt(2000),
  note: opt(1000),
});

export const RouteSchema = z.object({ route: z.enum(["platform", "staffed"]) });

export const FundingSchema = z.object({
  kind: z.enum(["opening", "top_up"]),
  amountYen: z.coerce.number().int().min(1).max(10_000_000_000),
});

export const ExitSchema = z.object({ reason: z.string().trim().min(1).max(1000) });

export const SimQuerySchema = z.object({
  seeds: z.coerce.number().int().min(1).max(8).default(2),
  subset: z.enum(["all", "scarce", "ample", "capture", "drift", "small_facility", "shock"]).default("all"),
});
