import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ContributionActionSchema } from "@/lib/rcs/validation";
import { actOnContribution } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/contributions/[id]">) => {
  const { user, me } = await requireMember(req);
  await actOnContribution(me.id, user.id, (await ctx.params).id, await parseBody(req, ContributionActionSchema));
  return rjson({ ok: true });
});
