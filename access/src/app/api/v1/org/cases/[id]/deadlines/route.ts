import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { DeadlineSchema } from "@/lib/validation";
import { addDeadline } from "@/lib/repo/cases";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/cases/[id]/deadlines">) => {
  const u = await requireOrg(req, "case:write");
  const { id } = await ctx.params;
  return json({ deadline: await addDeadline(u.orgId, u.id, id, await parseBody(req, DeadlineSchema)) }, 201);
});
