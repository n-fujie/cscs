import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { OpportunitySchema } from "@/lib/rcs/validation";
import { createOpportunity, listOpportunities } from "@/lib/rcs/opportunity";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ opportunities: await listOpportunities(me.id) });
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createOpportunity(me.id, user.id, await parseBody(req, OpportunitySchema)), 201);
});
