import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";

export const DELETE = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { me } = await requireMember(req, { gate: false });
  await S.deleteTimeEntry(me.id, (await ctx.params).id);
  return rjson({ ok: true });
});
