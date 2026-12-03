import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { AllocationUpdateSchema } from "@/lib/validation";
import { updateAllocation } from "@/lib/repo/guarantees";

export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/allocations/[id]">) => {
  const u = await requireOrg(req, "guarantee:write");
  const { id } = await ctx.params;
  const b = await parseBody(req, AllocationUpdateSchema);
  await updateAllocation(u.orgId, u.id, id, b.action, b.action === "claim" ? b.claimYen : undefined);
  return json({ ok: true, simulationOnly: true });
});
