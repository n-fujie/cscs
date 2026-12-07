import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { AiUsageSchema } from "@/lib/rcs/validation";
import { addAiUsage } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/ai-usage">) => {
  const { user, me } = await requireMember(req);
  return rjson(await addAiUsage(me.id, user.id, (await ctx.params).id, await parseBody(req, AiUsageSchema)), 201);
});
