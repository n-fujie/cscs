import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { HoldRequestSchema } from "@/lib/validation";
import { requestHold } from "@/lib/repo/cases";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/cases/[id]/holds">) => {
  const u = await requireOrg(req, "hold:request");
  const { id } = await ctx.params;
  const b = await parseBody(req, HoldRequestSchema);
  return json({ hold: await requestHold(u.orgId, u.id, id, b.propertyLabel, b.holdUntil) }, 201);
});
