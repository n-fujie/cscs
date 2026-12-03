import type { NextRequest } from "next/server";
import { ApiError, json, parseBody, requireOrg, route } from "@/lib/http";
import { CasePatchSchema } from "@/lib/validation";
import { deleteCase, getCase, listDeadlines, listEvents, listHolds, patchCase } from "@/lib/repo/cases";
import { listAllocations, listCosts } from "@/lib/repo/guarantees";

type Ctx = RouteContext<"/api/v1/org/cases/[id]">;

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:read");
  const { id } = await ctx.params;
  const c = await getCase(u.orgId, id);
  if (!c) throw new ApiError(404, "not_found");
  const [deadlines, events, holds, allocations, costs] = await Promise.all([
    listDeadlines(u.orgId, id),
    listEvents(u.orgId, id),
    listHolds(u.orgId, id),
    listAllocations(u.orgId, id),
    listCosts(u.orgId, id),
  ]);
  return json({ case: c, deadlines, events, holds, allocations, costs });
});

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:write");
  const { id } = await ctx.params;
  return json({ case: await patchCase(u.orgId, u.id, id, await parseBody(req, CasePatchSchema)) });
});

export const DELETE = route(async (req: NextRequest, ctx: Ctx) => {
  const u = await requireOrg(req, "case:delete");
  const { id } = await ctx.params;
  await deleteCase(u.orgId, u.id, id);
  return json({ ok: true });
});
