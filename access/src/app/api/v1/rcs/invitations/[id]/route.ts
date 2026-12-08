import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { revokeInvitation } from "@/lib/rcs/security";

/** The inviter withdraws an unused invitation. Never gated. */
export const DELETE = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { user, me } = await requireMember(req, { gate: false });
  const id = (await ctx.params).id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return rjson({ error: "not_found" }, 404);
  await revokeInvitation(me.id, user.id, id);
  return rjson({ revoked: true });
});
