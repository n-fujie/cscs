import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { VoteSchema } from "@/lib/rcs/validation";
import { vote } from "@/lib/rcs/governance";
import { rateLimit } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/proposals/[id]/votes">) => {
  const { user, me } = await requireMember(req);
  await rateLimit("vote", me.id);
  return rjson(await vote(me.id, user.id, (await ctx.params).id, await parseBody(req, VoteSchema)));
});
