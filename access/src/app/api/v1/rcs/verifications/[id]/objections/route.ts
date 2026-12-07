import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ObjectionSchema } from "@/lib/rcs/validation";
import { objectToVerification } from "@/lib/rcs/verification";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/verifications/[id]/objections">) => {
  const { user, me } = await requireMember(req);
  return rjson(await objectToVerification(me.id, user.id, (await ctx.params).id, await parseBody(req, ObjectionSchema)), 201);
});
