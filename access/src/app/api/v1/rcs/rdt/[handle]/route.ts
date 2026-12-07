import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { ApiError } from "@/lib/http";
import { profileByHandle } from "@/lib/rcs/works";
import { rdtView } from "@/lib/rcs/rdt";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/rdt/[handle]">) => {
  const { me } = await requireMember(req);
  const p = await profileByHandle((await ctx.params).handle);
  if (!p) throw new ApiError(404, "not_found");
  return rjson(await rdtView(me.id, p.id));
});
