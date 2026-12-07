import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { WithdrawSchema } from "@/lib/rcs/validation";
import { withdrawEvidence } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/evidence/[id]/withdraw">) => {
  const { user, me } = await requireMember(req);
  await withdrawEvidence(me.id, user.id, (await ctx.params).id, (await parseBody(req, WithdrawSchema)).reason);
  return rjson({ ok: true });
});
