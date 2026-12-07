import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ResolveSchema } from "@/lib/rcs/validation";
import { resolveObjection } from "@/lib/rcs/verification";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/objections/[id]/resolve">) => {
  const { user, me } = await requireMember(req);
  await resolveObjection(me.id, user.id, (await ctx.params).id, await parseBody(req, ResolveSchema));
  return rjson({ ok: true });
});
