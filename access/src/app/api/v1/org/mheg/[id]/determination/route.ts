import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MhegDeterminationSchema } from "@/lib/validation";
import { determineHighImpact } from "@/lib/repo/governance";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/mheg/[id]/determination">) => {
  const u = await requireOrg(req, "mheg:write");
  const { id } = await ctx.params;
  await determineHighImpact(u.orgId, u.id, id, await parseBody(req, MhegDeterminationSchema));
  return json({ ok: true });
});
