import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { z } from "zod";
import { AuditReviewerSchema } from "@/lib/rcs/validation";
import { joinAsReviewer, recuse } from "@/lib/rcs/audits";

const Body = z.union([z.object({ action: z.literal("recuse") }), AuditReviewerSchema]);

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/audits/[id]/reviewers">) => {
  const { user, me } = await requireMember(req);
  const id = (await ctx.params).id;
  const b = await parseBody(req, Body);
  if ("action" in b) { await recuse(me.id, user.id, id); return rjson({ ok: true }); }
  return rjson(await joinAsReviewer(me.id, user.id, id, b), 201);
});
