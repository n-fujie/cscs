import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/protection/store";
import * as V from "@/lib/protection/validation";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.describeCandidate(me.id, user.id, (await ctx.params).id, await parseBody(req, V.CandidateSchema)), 201);
});
