import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/production/store";
import * as V from "@/lib/production/validation";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  const { resourceCode } = await parseBody(req, V.LinkSchema);
  await S.linkResource(me.id, user.id, (await ctx.params).id, resourceCode);
  return rjson({ ok: true });
});
