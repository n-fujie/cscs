import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MhegClosingSchema } from "@/lib/validation";
import { closeQuestion } from "@/lib/repo/governance";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/org/mheg/[id]/closing">) => {
  const u = await requireOrg(req, "mheg:write");
  const { id } = await ctx.params;
  await closeQuestion(u.orgId, u.id, id, await parseBody(req, MhegClosingSchema));
  return json({ ok: true });
});
