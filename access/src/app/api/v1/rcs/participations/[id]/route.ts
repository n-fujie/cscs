import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { ParticipationActionSchema } from "@/lib/rcs/validation";
import { actOnParticipation } from "@/lib/rcs/opportunity";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/participations/[id]">) => {
  const { user, me } = await requireMember(req);
  return rjson(await actOnParticipation(me.id, user.id, (await ctx.params).id, await parseBody(req, ParticipationActionSchema)));
});
