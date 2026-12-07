import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ContributionSchema } from "@/lib/rcs/validation";
import { addContribution } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/contributions">) => {
  const { user, me } = await requireMember(req);
  return rjson(await addContribution(me.id, user.id, (await ctx.params).id, await parseBody(req, ContributionSchema)), 201);
});
