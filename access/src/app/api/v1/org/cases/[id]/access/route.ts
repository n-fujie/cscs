import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import * as S from "@/lib/recourse/store";
import * as V from "@/lib/recourse/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:read");
  return json(await S.listAccess(u.orgId, (await ctx.params).id));
});
/** Records one access state. Contract, possession and continuity need independent evidence. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:write");
  return json(await S.recordAccess(u.orgId, u.id, (await ctx.params).id, await parseBody(req, V.AccessEventSchema)), 201);
});
