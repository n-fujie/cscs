import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { AuditItemSchema } from "@/lib/rcs/validation";
import { addItem } from "@/lib/rcs/audits";
import { rateLimit } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/audits/[id]/items">) => {
  const { user, me } = await requireMember(req);
  await rateLimit("auditItem", me.id);
  return rjson(await addItem(me.id, user.id, (await ctx.params).id, await parseBody(req, AuditItemSchema)), 201);
});
