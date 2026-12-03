import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { DeadlineOutcomeSchema } from "@/lib/validation";
import { setDeadlineOutcome } from "@/lib/repo/cases";

export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/deadlines/[id]">) => {
  const u = await requireOrg(req, "case:write");
  const { id } = await ctx.params;
  await setDeadlineOutcome(u.orgId, u.id, id, (await parseBody(req, DeadlineOutcomeSchema)).outcome);
  return json({ ok: true });
});
