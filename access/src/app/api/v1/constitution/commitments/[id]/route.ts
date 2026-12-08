import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";
import * as V from "@/lib/constitution/validation";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user, me } = await requireMember(req);
  const b = await parseBody(req, V.CommitmentActionSchema);
  await S.settleCommitment(me.id, user.id, (await ctx.params).id, b.action, b.note);
  return rjson({ ok: true });
});
