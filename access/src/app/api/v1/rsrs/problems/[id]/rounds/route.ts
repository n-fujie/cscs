import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/rsrs/store";
import * as V from "@/lib/rsrs/validation";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user, me } = await requireMember(req);
  const b = await parseBody(req, V.RoundSchema);
  return rjson(await S.runRound(me.id, user.id, (await ctx.params).id, b.policy ?? undefined), 201);
});
