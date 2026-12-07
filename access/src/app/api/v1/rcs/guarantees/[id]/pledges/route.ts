import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { PledgeSchema } from "@/lib/rcs/validation";
import { pledge } from "@/lib/rcs/opportunity";
import { rateLimit } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/guarantees/[id]/pledges">) => {
  const { user, me } = await requireMember(req);
  await rateLimit("pledge", me.id);
  return rjson(await pledge(me.id, user.id, (await ctx.params).id, await parseBody(req, PledgeSchema)), 201);
});
