import type { NextRequest } from "next/server";
import { json, requireOrg, route } from "@/lib/http";
import { SimQuerySchema } from "@/lib/recourse/validation";
import { panel, sixCase, type Scenario } from "@/lib/recourse/core";

const SUBSETS: Record<string, ((s: Scenario) => boolean) | undefined> = {
  all: undefined, scarce: (s) => s.scarce, ample: (s) => !s.scarce, capture: (s) => s.capture, drift: (s) => s.drift, small_facility: (s) => s.smallFacility, shock: (s) => s.shock,
};

/** First-panel mechanism study on this project's own seeds. Synthetic; not a field effect. */
export const GET = route(async (req: NextRequest) => {
  await requireOrg(req, "case:read");
  const p = SimQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const seeds = Array.from({ length: p.seeds }, (_, i) => i);
  const { rows, violations, staffedIdentical, platformCostPerRun, referrals, conditions } = panel(seeds, SUBSETS[p.subset]);
  return json({ rows, violations, staffedIdentical, platformCostPerRun, referrals, conditions, seeds, subset: p.subset, sixCase: sixCase(), dataKind: "synthetic" });
});
