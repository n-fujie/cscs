import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { StageSchema } from "@/lib/validation";
import { setStage } from "@/lib/repo/cases";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/cases/[id]/stages">) => {
  const u = await requireOrg(req, "case:write");
  const { id } = await ctx.params;
  const b = await parseBody(req, StageSchema);
  return json({ case: await setStage(u.orgId, u.id, id, b.version, b.stage, b.done) });
});
