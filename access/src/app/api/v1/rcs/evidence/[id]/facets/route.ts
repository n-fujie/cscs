import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { evidenceFacetsFor } from "@/lib/rcs/attribution";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/evidence/[id]/facets">) => {
  const { me } = await requireMember(req);
  return rjson({ facets: await evidenceFacetsFor(me.id, (await ctx.params).id) });
});
