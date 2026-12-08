import type { NextRequest } from "next/server";
import { json, requireOrg, route } from "@/lib/http";
import * as S from "@/lib/recourse/store";
type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "guarantee:read");
  return json({ ledger: await S.ledger(u.orgId, (await ctx.params).id), simulationOnly: true });
});
