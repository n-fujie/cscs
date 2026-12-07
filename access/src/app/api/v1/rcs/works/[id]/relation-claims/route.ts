import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { RelationClaimSchema } from "@/lib/rcs/validation";
import { addRelationClaim, relationClaimsFor } from "@/lib/rcs/attribution";

export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/relation-claims">) => {
  const { me } = await requireMember(req);
  return rjson({ claims: await relationClaimsFor(me.id, (await ctx.params).id) });
});

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/works/[id]/relation-claims">) => {
  const { user, me } = await requireMember(req);
  return rjson(await addRelationClaim(me.id, user.id, (await ctx.params).id, await parseBody(req, RelationClaimSchema)), 201);
});
