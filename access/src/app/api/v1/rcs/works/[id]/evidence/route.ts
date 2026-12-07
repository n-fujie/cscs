import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { EvidenceSchema } from "@/lib/rcs/validation";
import { addEvidence } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/evidence">) => {
  const { user, me } = await requireMember(req);
  return rjson(await addEvidence(me.id, user.id, (await ctx.params).id, await parseBody(req, EvidenceSchema)), 201);
});
