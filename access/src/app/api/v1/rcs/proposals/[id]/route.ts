import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { proposalDetail, tally, withdrawProposal } from "@/lib/rcs/governance";
import { rjson } from "@/lib/rcs/http";

type Ctx = RouteContext<"/api/v1/rcs/proposals/[id]">;

export const GET = route(async (_req: NextRequest, ctx: Ctx) => rjson(await proposalDetail((await ctx.params).id)));

const Action = z.object({ action: z.enum(["tally", "withdraw"]) });

export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  const { action } = await parseBody(req, Action);
  const id = (await ctx.params).id;
  if (action === "withdraw") { await withdrawProposal(me.id, user.id, id); return rjson({ ok: true }); }
  return rjson(await tally(me.id, user.id, id));
});
