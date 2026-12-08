import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/atlas/store";
import * as V from "@/lib/atlas/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ investigations: await S.listInvestigations() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createInvestigation(me.id, user.id, await parseBody(req, V.InvestigationSchema)), 201);
});
