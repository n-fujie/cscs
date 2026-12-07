import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { VerificationActionSchema } from "@/lib/rcs/validation";
import { withdrawVerification } from "@/lib/rcs/verification";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/verifications/[id]">) => {
  const { user, me } = await requireMember(req);
  const b = await parseBody(req, VerificationActionSchema);
  await withdrawVerification(me.id, user.id, (await ctx.params).id, b.reason);
  return rjson({ ok: true });
});
