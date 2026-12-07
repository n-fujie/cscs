import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { OwnerResponseSchema } from "@/lib/rcs/validation";
import { respondToRequest } from "@/lib/rcs/verification";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/requests/[id]/respond">) => {
  const { user, me } = await requireMember(req);
  await respondToRequest(me.id, user.id, (await ctx.params).id, await parseBody(req, OwnerResponseSchema));
  return rjson({ ok: true });
});
