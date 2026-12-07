import type { NextRequest } from "next/server";
import { ApiError, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { creditDimensions, redactFor } from "@/lib/rcs/credit";
import { profileByHandle } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/credit/[handle]">) => {
  const { me } = await requireMember(req);
  const p = await profileByHandle((await ctx.params).handle);
  if (!p) throw new ApiError(404, "not_found");
  const dims = await creditDimensions(p.id);
  return rjson({ subject: { handle: p.handle, displayName: p.display_name }, note: "Separate states, never combined into one value. No participation is granted or refused on their basis.", dimensions: p.id === me.id ? dims : redactFor(dims) });
});
