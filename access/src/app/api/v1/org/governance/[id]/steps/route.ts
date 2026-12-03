import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { GovernanceStepSchema } from "@/lib/validation";
import { addStep } from "@/lib/repo/governance";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/governance/[id]/steps">) => {
  const u = await requireOrg(req, "governance:write");
  const { id } = await ctx.params;
  await addStep(u.orgId, u.id, id, await parseBody(req, GovernanceStepSchema));
  return json({ ok: true }, 201);
});
