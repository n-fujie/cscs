import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { PledgeWithdrawSchema } from "@/lib/rcs/validation";
import { withdrawPledge } from "@/lib/rcs/opportunity";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/pledges/[id]/withdraw">) => {
  const { user, me } = await requireMember(req);
  await withdrawPledge(me.id, user.id, (await ctx.params).id, (await parseBody(req, PledgeWithdrawSchema)).reason);
  return rjson({ ok: true });
});
