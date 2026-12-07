import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { OpportunityActionSchema } from "@/lib/rcs/validation";
import { actOnOpportunity } from "@/lib/rcs/opportunity";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/opportunities/[id]">) => {
  const { user, me } = await requireMember(req);
  await actOnOpportunity(me.id, user.id, (await ctx.params).id, (await parseBody(req, OpportunityActionSchema)).action);
  return rjson({ ok: true });
});
