import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/production/store";
import * as V from "@/lib/production/validation";

type Ctx = { params: Promise<{ id: string }> };

/** A constructed WDT diagnostic. With {"default": true} the fixture's §11.2 profile is used. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  const { id } = await ctx.params;
  const body = await req.clone().json().catch(() => ({}));
  if (body && body.default === true) return rjson(await S.runDefaultWdt(me.id, user.id, id), 201);
  return rjson(await S.runWdt(me.id, user.id, id, await parseBody(req, V.WdtRunSchema)), 201);
});
