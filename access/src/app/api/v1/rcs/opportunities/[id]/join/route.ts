import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { JoinSchema } from "@/lib/rcs/validation";
import { join } from "@/lib/rcs/opportunity";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/opportunities/[id]/join">) => {
  const { user, me } = await requireMember(req);
  return rjson(await join(me.id, user.id, (await ctx.params).id, await parseBody(req, JoinSchema)), 201);
});
