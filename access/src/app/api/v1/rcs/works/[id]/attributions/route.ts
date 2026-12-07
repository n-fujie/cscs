import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { AttributionSchema } from "@/lib/rcs/validation";
import { addAttribution, attributionsFor } from "@/lib/rcs/attribution";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/attributions">) => {
  const { me } = await requireMember(req);
  return rjson({ attributions: await attributionsFor(me.id, (await ctx.params).id) });
});

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/attributions">) => {
  const { user, me } = await requireMember(req);
  return rjson(await addAttribution(me.id, user.id, (await ctx.params).id, await parseBody(req, AttributionSchema)), 201);
});
