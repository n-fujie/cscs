import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { withdrawAttribution } from "@/lib/rcs/attribution";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/attributions/[id]">) => {
  const { user, me } = await requireMember(req);
  await withdrawAttribution(me.id, user.id, (await ctx.params).id);
  return rjson({ ok: true });
});
