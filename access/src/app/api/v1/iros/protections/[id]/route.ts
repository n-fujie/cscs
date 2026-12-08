import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/iros/store";
import * as V from "@/lib/iros/validation";

/** Record the current material bearer and intervention regime; a change expires the prior finding. */
export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user } = await requireMember(req);
  return rjson(await S.checkProtection(user.id, (await ctx.params).id, await parseBody(req, V.ProtectionChangeSchema)));
});
