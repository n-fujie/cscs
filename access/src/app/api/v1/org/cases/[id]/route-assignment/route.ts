import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import * as S from "@/lib/recourse/store";
import * as V from "@/lib/recourse/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Platform or the staffed control route (same contracts and powers, no platform). */
export const PUT = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:write");
  const { route: r } = await parseBody(req, V.RouteSchema);
  await S.setRoute(u.orgId, u.id, (await ctx.params).id, r);
  return json({ ok: true });
});
