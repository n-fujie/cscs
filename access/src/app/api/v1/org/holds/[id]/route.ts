import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { HoldDecisionSchema } from "@/lib/validation";
import { decideHold } from "@/lib/repo/cases";

export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/holds/[id]">) => {
  const b = await parseBody(req, HoldDecisionSchema);
  const u = await requireOrg(req, b.decision === "released" ? "hold:request" : "hold:decide");
  const { id } = await ctx.params;
  await decideHold(u.orgId, u.id, id, b.decision);
  return json({ ok: true });
});
