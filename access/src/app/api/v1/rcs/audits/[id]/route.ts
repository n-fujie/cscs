import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { AuditActionSchema } from "@/lib/rcs/validation";
import { actOnAudit, auditDetail } from "@/lib/rcs/audits";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/audits/[id]">) => {
  const { me } = await requireMember(req);
  return rjson(await auditDetail(me.id, (await ctx.params).id));
});

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/audits/[id]">) => {
  const { user, me } = await requireMember(req);
  const { action } = await parseBody(req, AuditActionSchema);
  return rjson(await actOnAudit(me.id, user.id, (await ctx.params).id, action));
});
