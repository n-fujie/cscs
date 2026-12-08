import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";
import * as V from "@/lib/constitution/validation";

export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  await requireMember(req);
  return rjson(await S.expiryDetail((await ctx.params).id));
});
export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.expiryAction(me.id, user.id, (await ctx.params).id, await parseBody(req, V.ExpiryActionSchema)));
});
