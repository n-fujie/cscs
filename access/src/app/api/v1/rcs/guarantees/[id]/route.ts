import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { z } from "zod";
import { revokeGuarantee } from "@/lib/rcs/opportunity";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/guarantees/[id]">) => {
  const { user, me } = await requireMember(req);
  await parseBody(req, z.object({ action: z.literal("revoke") }));
  await revokeGuarantee(me.id, user.id, (await ctx.params).id);
  return rjson({ ok: true });
});
