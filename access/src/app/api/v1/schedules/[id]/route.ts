import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/schedules/store";
import { CorrectionSchema } from "@/lib/schedules/validation";

type Ctx = { params: Promise<{ id: string }> };
export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const { me } = await requireMember(req);
  return rjson(await S.documentDetail(me.id, (await ctx.params).id));
});
/** A correction: a new version with its reason. Earlier versions are never overwritten. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.correctDocument(me.id, user.id, (await ctx.params).id, await parseBody(req, CorrectionSchema)), 201);
});
