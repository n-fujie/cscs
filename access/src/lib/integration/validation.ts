import { z } from "zod";

/** Bounded so one request cannot tie up the server: at most 32 seeds; population and horizon capped. */
export const ParamsSchema = z.object({
  n: z.number().int().min(20).max(120), incumbents: z.number().int().min(10).max(100), T: z.number().int().min(12).max(48),
  shockRate: z.number().min(0).max(0.2), incidentRate: z.number().min(0).max(0.1), resourcesPerCapita: z.number().min(0.05).max(0.8),
  automationMax: z.number().min(0).max(0.9), guarantorCap: z.number().int().min(1).max(99), vendorPull: z.number().min(0.5).max(3),
  vendors: z.number().int().min(2).max(8), markLife: z.number().int().min(1).max(48), staffPerPeriod: z.number().int().min(0).max(20), reviewEvery: z.number().int().min(2).max(12),
}).partial().refine((p) => p.incumbents === undefined || p.n === undefined || p.incumbents < p.n, { message: "incumbents_must_be_fewer_than_n" });

export const SimQuerySchema = z.object({
  seeds: z.coerce.number().int().min(2).max(32).default(8),
  sensitivity: z.enum(["0", "1"]).default("1"),
});

export const RunSchema = z.object({
  label: z.string().trim().min(1).max(200),
  seeds: z.number().int().min(2).max(32).default(8),
  params: ParamsSchema.default({}),
});
