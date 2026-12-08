import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import * as S from "@/lib/recourse/store";
import * as V from "@/lib/recourse/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Sponsor exit: new commitments stop; outstanding ones stay funded and claimable (run-off). */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "guarantee:write");
  await S.sponsorExit(u.orgId, u.id, (await ctx.params).id, await parseBody(req, V.ExitSchema));
  return json({ ok: true, simulationOnly: true });
});
