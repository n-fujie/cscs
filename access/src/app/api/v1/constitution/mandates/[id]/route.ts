import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user, me } = await requireMember(req);
  const b = await parseBody(req, z.object({ action: z.literal("resign"), reason: z.string().trim().min(1).max(2000) }));
  await S.resignMandate(me.id, user.id, (await ctx.params).id, b.reason);
  return rjson({ ok: true });
});
