import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { HashCheckSchema } from "@/lib/rcs/validation";
import { checkHash } from "@/lib/rcs/works";
import { recordPossession } from "@/lib/rcs/attribution";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/check-hash">) => {
  const { me } = await requireMember(req);
  const { sha256 } = await parseBody(req, HashCheckSchema);
  const id = (await ctx.params).id;
  const out = await checkHash(me.id, id, sha256);
  // Presenting a matching file is recorded as a possession check: holding at that time, nothing more.
  await recordPossession(me.id, id, sha256, out.match);
  return rjson(out);
});
