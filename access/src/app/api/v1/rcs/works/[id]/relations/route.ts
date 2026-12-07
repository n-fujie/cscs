import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { RelationSchema } from "@/lib/rcs/validation";
import { addRelation } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/relations">) => {
  const { user, me } = await requireMember(req);
  await addRelation(me.id, user.id, (await ctx.params).id, await parseBody(req, RelationSchema));
  return rjson({ ok: true }, 201);
});
