import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { VerificationSchema } from "@/lib/rcs/validation";
import { submitVerification } from "@/lib/rcs/verification";
import { rateLimit } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/requests/[id]/verifications">) => {
  const { user, me } = await requireMember(req);
  await rateLimit("verify", me.id);
  return rjson(await submitVerification(me.id, user.id, (await ctx.params).id, await parseBody(req, VerificationSchema)), 201);
});
