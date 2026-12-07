import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { HashCheckSchema } from "@/lib/rcs/validation";
import { checkHash } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/check-hash">) => {
  const { me } = await requireMember(req);
  const { sha256 } = await parseBody(req, HashCheckSchema);
  return rjson(await checkHash(me.id, (await ctx.params).id, sha256));
});
