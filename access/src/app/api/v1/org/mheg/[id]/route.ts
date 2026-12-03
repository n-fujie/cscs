import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MhegItemSchema } from "@/lib/validation";
import { updateAssessmentItem } from "@/lib/repo/governance";

export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/mheg/[id]">) => {
  const u = await requireOrg(req, "mheg:write");
  const { id } = await ctx.params;
  await updateAssessmentItem(u.orgId, u.id, id, await parseBody(req, MhegItemSchema));
  return json({ ok: true });
});
